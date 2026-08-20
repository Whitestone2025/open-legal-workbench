#!/usr/bin/env node

import assert from "node:assert/strict";
import { realpathSync } from "node:fs";
import { access, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { atomicWriteFile } from "../runtime/profile/profile-state.mjs";
import { installProfile, inspectProfile } from "./olw-profile.mjs";
import { PackManager } from "../runtime/packs/pack-manager.mjs";
import { configureModelSlots } from "../runtime/hermes/model-slots.mjs";
import { validateGoogleWorkspaceConfig } from "../runtime/connectors/google-workspace-policy.mjs";
import { inspectGogcliBinding } from "../runtime/connectors/gogcli-toolchain.mjs";
import { ensureGoogleKeyringSecret, GOOGLE_KEYRING_PASSWORD_ENV, googleKeyringParentEnvironment } from "../runtime/connectors/keyring-secret.mjs";
import { installPinnedGogcli } from "../runtime/connectors/gogcli-installer.mjs";
import gogcliRelease from "../integrations/google-workspace/gogcli-release.json" with { type: "json" };
import { executeGoogleRoot, prepareGoogleRoot } from "../runtime/connectors/google-root-bootstrap.mjs";
import { stageGoogleOauthCredentials } from "../runtime/connectors/google-oauth-credentials.mjs";
import { LawyerWorkspace } from "../runtime/operations/lawyer-workspace.mjs";
import { inspectNemoClawRuntime } from "../runtime/security/nemoclaw-runtime.mjs";

async function exists(path) {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

function parse(argv) {
  const [command, ...tokens] = argv;
  const options = { command };
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    assert.match(token, /^--[a-z][a-z-]*$/, `unknown argument: ${token}`);
    const value = tokens[index + 1];
    assert.ok(value && !value.startsWith("--"), `missing value for ${token}`);
    options[token.slice(2).replaceAll(/-([a-z])/g, (_, letter) => letter.toUpperCase())] = value;
    index += 1;
  }
  return options;
}

function exactOptions(options, allowed) {
  const normalized = allowed.map((item) => item.endsWith("?") ? item.slice(0, -1) : item);
  const unexpected = Object.keys(options).filter((key) => !["command", ...normalized].includes(key));
  assert.deepEqual(unexpected, [], `unsupported options: ${unexpected.join(", ")}`);
  for (const key of allowed.filter((item) => !item.endsWith("?"))) assert.ok(options[key], `--${key.replaceAll(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)} is required`);
}

function firmRecord(options) {
  assert.match(options.firmId, /^frm_[a-z0-9]{6,64}$/, "invalid --firm-id");
  assert.ok(options.firmName.trim().length >= 2, "invalid --firm-name");
  assert.match(options.jurisdiction, /^[A-Z0-9][A-Z0-9._-]{1,31}$/, "invalid --jurisdiction");
  return {
    schemaVersion: "1.0",
    firmId: options.firmId,
    name: options.firmName.trim(),
    defaultJurisdiction: options.jurisdiction,
    contentPolicy: "lawyer-supplied-packs-only",
    externalEffects: "deny-unless-exactly-approved",
    legalAuthority: "none-bundled"
  };
}

async function initializeFirm(options) {
  exactOptions(options, ["root", "firmId", "firmName", "jurisdiction"]);
  const root = resolve(options.root);
  const installManifest = resolve(root, "profiles", "open-legal-workbench", ".olw-install.json");
  const profile = await exists(installManifest) ? await inspectProfile({ root }) : await installProfile({ root });
  assert.equal(profile.ok, true, "isolated profile failed verification");
  const manager = new PackManager({ isolatedRoot: root });
  await manager.initialize();
  const path = resolve(root, "profiles", "open-legal-workbench", "workspace", "firm.json");
  const desired = firmRecord(options);
  let replayed = false;
  if (await exists(path)) {
    const current = JSON.parse(await readFile(path, "utf8"));
    assert.deepEqual(current, desired, "firm workspace already belongs to a different configuration");
    replayed = true;
  } else {
    await atomicWriteFile(path, `${JSON.stringify(desired, null, 2)}\n`);
  }
  return { schemaVersion: "1.0", command: "init", profileId: "open-legal-workbench", firmId: desired.firmId, workspace: resolve(path, ".."), replayed, doctor: true, ok: true };
}

async function lawyerWorkspace(rootInput) {
  const root = resolve(rootInput);
  const doctor = await inspectProfile({ root });
  assert.equal(doctor.ok, true, "isolated profile failed verification");
  return new LawyerWorkspace({ isolatedRoot: root });
}

async function storeGoogleBinding(rootInput, input, command) {
  const root = resolve(rootInput);
  const doctor = await inspectProfile({ root });
  assert.equal(doctor.ok, true, "isolated profile failed verification");
  const profileRoot = resolve(root, "profiles", "open-legal-workbench");
  const desired = validateGoogleWorkspaceConfig(input, root);
  const keyring = await ensureGoogleKeyringSecret(root);
  const path = resolve(profileRoot, "state", "connectors", "google-workspace.json");
  let replayed = false;
  if (await exists(path)) {
    const current = JSON.parse(await readFile(path, "utf8"));
    assert.deepEqual(current, desired, "Google Workspace binding differs; migrate or explicitly replace it instead of overwriting");
    replayed = true;
  } else {
    await atomicWriteFile(path, `${JSON.stringify(desired, null, 2)}\n`);
  }
  return { schemaVersion: "1.0", command, account: desired.account, driveRootId: desired.driveRootId, storageMode: desired.storageMode, keyringReady: keyring.ready, keyringCreated: keyring.created, replayed, ok: true };
}

export async function runCli(argv = process.argv.slice(2)) {
  const options = parse(argv);
  if (options.command === "init") return initializeFirm(options);
  if (options.command === "import-pack") {
    exactOptions(options, ["root", "source", "actorId"]);
    return new PackManager({ isolatedRoot: options.root }).importPack({ sourceRoot: options.source, actorId: options.actorId });
  }
  if (options.command === "activate-pack") {
    exactOptions(options, ["root", "packDigest", "actorId", "decisionId", "decidedAt", "expiresAt"]);
    const decision = { decisionId: options.decisionId, actorId: options.actorId, actorType: "qualified-human", decision: "approve", packDigest: options.packDigest, decidedAt: options.decidedAt, expiresAt: options.expiresAt };
    return new PackManager({ isolatedRoot: options.root }).activatePack({ packDigest: options.packDigest, decision });
  }
  if (options.command === "rollback-pack") {
    exactOptions(options, ["root", "packId", "activationId", "actorId"]);
    return new PackManager({ isolatedRoot: options.root }).rollbackPack({ packId: options.packId, activationId: options.activationId, actorId: options.actorId, actorType: "qualified-human" });
  }
  if (options.command === "verify-packs") {
    exactOptions(options, ["root"]);
    return new PackManager({ isolatedRoot: options.root }).verify();
  }
  if (options.command === "configure-models") {
    exactOptions(options, ["root", "file"]);
    const profileRoot = resolve(options.root, "profiles", "open-legal-workbench");
    const configured = await configureModelSlots(profileRoot, JSON.parse(await readFile(resolve(options.file), "utf8")));
    return { schemaVersion: "1.0", command: "configure-models", profileId: "open-legal-workbench", slots: Object.keys(configured.slots), ok: true };
  }
  if (options.command === "configure-google") {
    exactOptions(options, ["root", "file"]);
    const root = resolve(options.root);
    return storeGoogleBinding(root, JSON.parse(await readFile(resolve(options.file), "utf8")), "configure-google");
  }
  if (options.command === "bind-google") {
    exactOptions(options, ["root", "account", "driveRootId"]);
    const root = resolve(options.root);
    return storeGoogleBinding(root, {
      schemaVersion: "1.0",
      enabled: true,
      account: options.account,
      driveRootId: options.driveRootId,
      gogHome: resolve(root, "gog"),
      keyring: { backend: "file", passwordEnv: GOOGLE_KEYRING_PASSWORD_ENV },
      storageMode: "google-workspace"
    }, "bind-google");
  }
  if (options.command === "google-root-plan") {
    exactOptions(options, ["account", "name"]);
    return { schemaVersion: "1.0", command: "google-root-plan", ...prepareGoogleRoot({ account: options.account, name: options.name }) };
  }
  if (options.command === "google-root-create") {
    exactOptions(options, ["root", "account", "name", "approvedHash", "executor"]);
    const root = resolve(options.root);
    const doctor = await inspectProfile({ root });
    assert.equal(doctor.ok, true, "isolated profile failed verification");
    const result = await executeGoogleRoot({ isolatedRoot: root, binaryPath: resolve(root, "bin", "gog"), account: options.account, name: options.name, approvedHash: options.approvedHash, executor: options.executor });
    return { schemaVersion: "1.0", command: "google-root-create", ...result };
  }
  if (options.command === "install-google-connector") {
    exactOptions(options, ["root"]);
    const root = resolve(options.root);
    const doctor = await inspectProfile({ root });
    assert.equal(doctor.ok, true, "isolated profile failed verification");
    const result = await installPinnedGogcli({ isolatedRoot: root, release: gogcliRelease });
    return { schemaVersion: "1.0", command: "install-google-connector", ...result };
  }
  if (options.command === "stage-google-credentials") {
    exactOptions(options, ["root", "file"]);
    const root = resolve(options.root);
    const doctor = await inspectProfile({ root });
    assert.equal(doctor.ok, true, "isolated profile failed verification");
    const result = await stageGoogleOauthCredentials({ isolatedRoot: root, sourcePath: options.file });
    return { schemaVersion: "1.0", command: "stage-google-credentials", destination: result.destination, credentialSha256: result.credentialSha256, bytes: result.bytes, replayed: result.replayed, ready: result.ready, ok: true };
  }
  if (options.command === "google-doctor") {
    exactOptions(options, ["root"]);
    const root = resolve(options.root);
    const doctor = await inspectProfile({ root });
    assert.equal(doctor.ok, true, "isolated profile failed verification");
    const profileRoot = resolve(root, "profiles", "open-legal-workbench");
    const config = validateGoogleWorkspaceConfig(JSON.parse(await readFile(resolve(profileRoot, "state", "connectors", "google-workspace.json"), "utf8")), root);
    const parentEnv = await googleKeyringParentEnvironment(root, process.env, config.keyring.passwordEnv);
    const result = await inspectGogcliBinding({ binaryPath: resolve(root, "bin", "gog"), isolatedRoot: root, config, parentEnv });
    return { schemaVersion: "1.0", command: "google-doctor", ...result };
  }
  if (options.command === "security-doctor") {
    exactOptions(options, ["root", "mode", "attestationFile?"]);
    const root = resolve(options.root);
    const doctor = await inspectProfile({ root });
    assert.equal(doctor.ok, true, "isolated profile failed verification");
    const result = await inspectNemoClawRuntime({ mode: options.mode, attestationPath: options.attestationFile ? resolve(options.attestationFile) : undefined });
    return { schemaVersion: "1.0", command: "security-doctor", profileId: "open-legal-workbench", ...result };
  }
  if (options.command === "create-client") {
    exactOptions(options, ["root", "file", "actorId"]);
    const result = await (await lawyerWorkspace(options.root)).createClient(JSON.parse(await readFile(resolve(options.file), "utf8")), options.actorId);
    return { schemaVersion: "1.0", command: "create-client", clientId: result.record.clientId, replayed: result.replayed, receiptId: result.receipt.receiptId, ok: true };
  }
  if (options.command === "open-matter") {
    exactOptions(options, ["root", "file", "actorId"]);
    const result = await (await lawyerWorkspace(options.root)).openMatter(JSON.parse(await readFile(resolve(options.file), "utf8")), options.actorId);
    return { schemaVersion: "1.0", command: "open-matter", matterId: result.record.matterId, replayed: result.replayed, receiptId: result.receipt.receiptId, ok: true };
  }
  if (options.command === "list-clients") {
    exactOptions(options, ["root"]);
    const records = await (await lawyerWorkspace(options.root)).listClients();
    return { schemaVersion: "1.0", command: "list-clients", clients: records, count: records.length, ok: true };
  }
  if (options.command === "list-matters") {
    exactOptions(options, ["root", "clientId"]);
    const records = await (await lawyerWorkspace(options.root)).listMatters(options.clientId);
    return { schemaVersion: "1.0", command: "list-matters", clientId: options.clientId, matters: records, count: records.length, ok: true };
  }
  if (options.command === "ingest-source") {
    exactOptions(options, ["root", "scopeFile", "file", "mediaType", "sourceName", "observedAt", "actorId"]);
    const scope = JSON.parse(await readFile(resolve(options.scopeFile), "utf8"));
    const result = await (await lawyerWorkspace(options.root)).ingestSource({ scope, sourcePath: options.file, mediaType: options.mediaType, sourceName: options.sourceName, observedAt: options.observedAt, actorId: options.actorId });
    return { schemaVersion: "1.0", command: "ingest-source", original: result.original, replayed: result.replayed, receiptId: result.receipt.receiptId, ok: true };
  }
  if (options.command === "run-package") {
    exactOptions(options, ["root", "file", "actorId"]);
    const path = resolve(options.file);
    const result = await (await lawyerWorkspace(options.root)).runPackage(JSON.parse(await readFile(path, "utf8")), path, options.actorId);
    return { schemaVersion: "1.0", command: "run-package", scope: result.state.scope, status: result.state.status, stages: result.state.completedStages.length, artifacts: result.state.artifacts.length, rendered: result.state.artifacts.filter((item) => item.format).length, renderDirectory: result.renderDirectory, approvals: result.state.approvals.length, receipts: result.receipts.length, externalEffects: result.state.externalEffects, replayed: result.replayed, ok: true };
  }
  if (options.command === "run-status") {
    exactOptions(options, ["root", "scopeFile"]);
    const result = await (await lawyerWorkspace(options.root)).runStatus(JSON.parse(await readFile(resolve(options.scopeFile), "utf8")));
    return { schemaVersion: "1.0", command: "run-status", run: result.run, status: result.operation.state.status, stages: result.operation.state.completedStages.length, artifacts: result.operation.state.artifacts, renderDirectory: result.renderDirectory, approvals: result.operation.state.approvals, receipts: result.operation.receipts.length, controlReceipts: result.controlReceipts.length, externalEffects: result.operation.state.externalEffects, ok: true };
  }
  throw new Error("usage: olw <init|create-client|open-matter|list-clients|list-matters|ingest-source|run-package|run-status|configure-models|install-google-connector|stage-google-credentials|google-root-plan|google-root-create|bind-google|configure-google|google-doctor|security-doctor|import-pack|activate-pack|rollback-pack|verify-packs> [options]");
}

const invoked = process.argv[1] ? realpathSync(process.argv[1]) : "";
if (invoked && invoked === realpathSync(fileURLToPath(import.meta.url))) {
  try {
    const result = await runCli();
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  } catch (error) {
    process.stderr.write(`${JSON.stringify({ schemaVersion: "1.0", command: process.argv[2] ?? null, error: error.message, ok: false }, null, 2)}\n`);
    process.exitCode = 1;
  }
}
