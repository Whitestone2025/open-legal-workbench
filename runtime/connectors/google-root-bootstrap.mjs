import { createHash } from "node:crypto";
import { access, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { assertControl } from "../core/errors.mjs";
import { canonicalJson } from "../core/canonical-json.mjs";
import { atomicWriteFile } from "../profile/profile-state.mjs";
import { GOOGLE_KEYRING_PASSWORD_ENV, googleKeyringParentEnvironment } from "./keyring-secret.mjs";
import { isolatedGogEnvironment, spawnJson } from "./gogcli-toolchain.mjs";

const FOLDER_MIME = "application/vnd.google-apps.folder";

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function validateInput({ account, name }) {
  assertControl(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(account ?? ""), "INVALID_GOOGLE_ACCOUNT", "an explicit Google account is required");
  assertControl(typeof name === "string" && /^[\p{L}\p{N} ._-]{2,80}$/u.test(name) && name.trim() === name, "INVALID_GOOGLE_ROOT_NAME", "Google root name must be 2-80 safe visible characters");
  return { account, name };
}

export function prepareGoogleRoot(input) {
  const exact = { schemaVersion: "1.0", action: "google.drive.root.create-or-reuse", parent: "root", ...validateInput(input) };
  const actionHash = sha256(canonicalJson(exact));
  return Object.freeze({ ...exact, actionHash, externalEffect: "create-one-private-drive-folder-if-absent", execute: false, ok: true });
}

function records(result) {
  if (Array.isArray(result)) return result;
  for (const key of ["files", "items", "results"]) if (Array.isArray(result?.[key])) return result[key];
  return [];
}

async function exists(path) {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

export async function executeGoogleRoot({ isolatedRoot, binaryPath, account, name, approvedHash, executor, invoke = spawnJson }) {
  const root = resolve(isolatedRoot);
  const plan = prepareGoogleRoot({ account, name });
  assertControl(approvedHash === plan.actionHash, "EXACT_APPROVAL_REQUIRED", "approved hash differs from the Google root plan");
  assertControl(typeof executor === "string" && /^[A-Za-z0-9._-]{2,80}$/.test(executor), "INVALID_EXECUTOR", "Google root creation requires an explicit executor ID");
  const parentEnv = await googleKeyringParentEnvironment(root);
  const env = isolatedGogEnvironment({ isolatedRoot: root, gogHome: resolve(root, "gog"), keyringPasswordEnv: GOOGLE_KEYRING_PASSWORD_ENV }, parentEnv);
  const binary = resolve(binaryPath);
  const listedAccounts = await invoke(binary, ["auth", "list", "--json", "--no-input"], env);
  const accounts = records(listedAccounts?.accounts ?? listedAccounts);
  const exactAccounts = accounts.filter((item) => item?.email === account);
  assertControl(exactAccounts.length === 1, "GOOGLE_ACCOUNT_NOT_AUTHORIZED", "planned Google account is not authorized exactly once in the isolated keyring");

  const receiptPath = resolve(root, "profiles", "open-legal-workbench", "state", "connectors", "google-root-bootstrap", `${plan.actionHash}.json`);
  let prior = null;
  if (await exists(receiptPath)) prior = JSON.parse(await readFile(receiptPath, "utf8"));
  const query = `name = '${name}' and mimeType = '${FOLDER_MIME}' and trashed = false`;
  const listArgs = ["--account", account, "--readonly", "--gmail-no-send", "--no-input", "--json", "drive", "ls", "--parent", "root", "--query", query, "--max", "10", "--no-all-drives"];
  const listed = await invoke(binary, listArgs, env);
  const matches = records(listed).filter((item) => item?.name === name && (!item.mimeType || item.mimeType === FOLDER_MIME));
  assertControl(matches.length <= 1, "AMBIGUOUS_GOOGLE_ROOT", "multiple private root folders match the exact approved name");

  let folder = matches[0] ?? null;
  let created = false;
  if (!folder) {
    const createdResult = await invoke(binary, ["--account", account, "--gmail-no-send", "--no-input", "--json", "drive", "mkdir", name, "--parent", "root"], env);
    folder = createdResult?.file ?? createdResult;
    created = true;
  }
  assertControl(typeof folder?.id === "string" && folder.id.length >= 5, "UNVERIFIED_GOOGLE_ROOT", "Google root creation did not return a folder ID");
  const readback = await invoke(binary, ["--account", account, "--readonly", "--gmail-no-send", "--no-input", "--json", "drive", "get", folder.id], env);
  assertControl(readback?.id === folder.id && readback?.name === name, "UNVERIFIED_GOOGLE_ROOT", "Google root readback differs from the approved plan");
  if (prior) {
    assertControl(prior.folderId === readback.id && prior.account === account && prior.name === name, "GOOGLE_ROOT_RECEIPT_CONFLICT", "stored Google root receipt differs from live readback");
  }
  const receipt = { schemaVersion: "1.0", actionHash: plan.actionHash, account, name, folderId: readback.id, parent: "root", executor, created: prior ? prior.created : created, readbackVerified: true };
  if (!prior) await atomicWriteFile(receiptPath, `${JSON.stringify(receipt, null, 2)}\n`, 0o600);
  return Object.freeze({ actionHash: plan.actionHash, account, name, driveRootId: readback.id, created: prior ? false : created, replayed: Boolean(prior) || !created, readbackVerified: true, receiptPath, externalEffects: created ? 1 : 0, ok: true });
}
