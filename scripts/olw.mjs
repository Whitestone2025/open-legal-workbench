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
  const unexpected = Object.keys(options).filter((key) => !["command", ...allowed].includes(key));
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
    const doctor = await inspectProfile({ root });
    assert.equal(doctor.ok, true, "isolated profile failed verification");
    const profileRoot = resolve(root, "profiles", "open-legal-workbench");
    const desired = validateGoogleWorkspaceConfig(JSON.parse(await readFile(resolve(options.file), "utf8")), root);
    const path = resolve(profileRoot, "state", "connectors", "google-workspace.json");
    let replayed = false;
    if (await exists(path)) {
      const current = JSON.parse(await readFile(path, "utf8"));
      assert.deepEqual(current, desired, "Google Workspace binding differs; migrate or explicitly replace it instead of overwriting");
      replayed = true;
    } else {
      await atomicWriteFile(path, `${JSON.stringify(desired, null, 2)}\n`);
    }
    return { schemaVersion: "1.0", command: "configure-google", account: desired.account, driveRootId: desired.driveRootId, storageMode: desired.storageMode, replayed, ok: true };
  }
  throw new Error("usage: olw <init|configure-models|configure-google|import-pack|activate-pack|rollback-pack|verify-packs> [options]");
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
