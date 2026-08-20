#!/usr/bin/env node

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { realpathSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { inspectProfile } from "./olw-profile.mjs";
import { GOOGLE_KEYRING_PASSWORD_ENV, googleKeyringParentEnvironment } from "../runtime/connectors/keyring-secret.mjs";
import { isolatedGogEnvironment } from "../runtime/connectors/gogcli-toolchain.mjs";
import { googleOauthCredentialPath, inspectStagedGoogleOauthCredentials } from "../runtime/connectors/google-oauth-credentials.mjs";

const AUTH_COMMANDS = new Set(["add", "credentials", "doctor", "list", "setup", "status"]);
const COMMON_FLAGS = new Set(["--help", "--json", "--plain", "--dry-run", "--verbose", "--version", "--gmail-no-send", "--readonly", "--no-input"]);
const COMMON_VALUE_FLAGS = new Set(["--color", "--client"]);
const COMMAND_FLAGS = Object.freeze({
  setup: new Set(["--create-project", "--enable-apis", "--login", "--force-consent", "--open-console"]),
  add: new Set(["--force-consent"]),
  credentials: new Set(),
  doctor: new Set(),
  list: new Set(),
  status: new Set()
});
const COMMAND_VALUE_FLAGS = Object.freeze({
  setup: new Set(["--gcloud-project", "--project-name", "--services", "--credentials"]),
  add: new Set(["--services", "--drive-scope", "--gmail-scope", "--timeout"]),
  credentials: new Set(),
  doctor: new Set(),
  list: new Set(),
  status: new Set()
});
const GOOGLE_SERVICES = new Set(["gmail", "calendar", "chat", "drive", "docs", "slides", "contacts", "tasks", "sheets", "people", "forms", "meet"]);

function isEmail(value) {
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value ?? "");
}

function validateServices(value) {
  const services = String(value).split(",").filter(Boolean);
  assert.ok(services.length > 0 && services.every((service) => GOOGLE_SERVICES.has(service)), "--services contains an unsupported Google surface");
}

export function parseGoogleAuthArguments(argv) {
  assert.equal(argv[0], "--root", "usage: olw-google-auth --root <isolated-root> -- auth <setup|add|credentials|doctor|list|status> [arguments]");
  assert.ok(argv[1] && argv[1] !== "--", "--root requires a value");
  assert.equal(argv[2], "--", "separate the isolated root from gog arguments with --");
  const args = argv.slice(3);
  assert.equal(args[0], "auth", "only gog auth commands are available through this onboarding wrapper");
  assert.ok(AUTH_COMMANDS.has(args[1]), `unsupported gog auth command: ${args[1] ?? "missing"}`);
  assert.ok(args.every((value) => typeof value === "string" && value.length > 0), "empty gog argument");
  const command = args[1];
  const positionals = [];
  const values = new Map();
  for (let index = 2; index < args.length; index += 1) {
    const token = args[index];
    assert.equal(token.includes("="), false, "inline auth flag values are forbidden; pass the value as a separate argument");
    if (!token.startsWith("--")) {
      positionals.push(token);
      continue;
    }
    if (COMMON_FLAGS.has(token) || COMMAND_FLAGS[command].has(token)) continue;
    if (COMMON_VALUE_FLAGS.has(token) || COMMAND_VALUE_FLAGS[command].has(token)) {
      const value = args[index + 1];
      assert.ok(value && !value.startsWith("--"), `${token} requires a value`);
      values.set(token, value);
      index += 1;
      continue;
    }
    assert.fail(`unsupported or unsafe gog auth flag: ${token}`);
  }

  if (values.has("--services")) validateServices(values.get("--services"));
  if (command === "add") assert.ok(positionals.length === 1 && isEmail(positionals[0]), "auth add requires exactly one explicit account email");
  if (command === "setup") {
    assert.ok(positionals.length <= 1 && (positionals.length === 0 || isEmail(positionals[0])), "auth setup accepts at most one explicit account email");
    if (values.has("--credentials")) assert.equal(resolve(values.get("--credentials")), googleOauthCredentialPath(resolve(argv[1])), "OAuth JSON must be the staged private profile credential");
  }
  if (["doctor", "list", "status"].includes(command)) assert.deepEqual(positionals, [], `${command} accepts no positional arguments`);
  if (command === "credentials") {
    assert.ok(["set", "list"].includes(positionals[0]), "auth credentials permits only set or list");
    if (positionals[0] === "set") {
      assert.equal(positionals.length, 2, "auth credentials set requires the staged OAuth JSON path");
      assert.equal(resolve(positionals[1]), googleOauthCredentialPath(resolve(argv[1])), "OAuth JSON must be the staged private profile credential");
    } else {
      assert.equal(positionals.length, 1, "auth credentials list accepts no additional arguments");
    }
  }
  return Object.freeze({ root: resolve(argv[1]), args: Object.freeze(args), command, credentialRequired: values.has("--credentials") || (command === "credentials" && positionals[0] === "set") });
}

export async function runGoogleAuth(argv = process.argv.slice(2), spawnImpl = spawn) {
  const { root, args, credentialRequired } = parseGoogleAuthArguments(argv);
  const doctor = await inspectProfile({ root });
  assert.equal(doctor.ok, true, "isolated profile failed verification");
  if (credentialRequired) await inspectStagedGoogleOauthCredentials(root);
  const parentEnv = await googleKeyringParentEnvironment(root);
  const env = isolatedGogEnvironment({ isolatedRoot: root, gogHome: resolve(root, "gog"), keyringPasswordEnv: GOOGLE_KEYRING_PASSWORD_ENV }, parentEnv);
  return new Promise((resolvePromise, reject) => {
    const child = spawnImpl(resolve(root, "bin", "gog"), args, { env, shell: false, stdio: "inherit" });
    child.once("error", reject);
    child.once("close", (code, signal) => {
      if (code !== 0) {
        const error = new Error(`gog auth exited ${code ?? `from signal ${signal}`}`);
        error.code = "GOG_AUTH_FAILED";
        reject(error);
        return;
      }
      resolvePromise({ schemaVersion: "1.0", command: "google-auth", authCommand: args[1], keyringReady: true, ok: true });
    });
  });
}

const invoked = process.argv[1] ? realpathSync(process.argv[1]) : "";
if (invoked && invoked === realpathSync(fileURLToPath(import.meta.url))) {
  try {
    const result = await runGoogleAuth();
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  } catch (error) {
    process.stderr.write(`${JSON.stringify({ schemaVersion: "1.0", command: "google-auth", error: error.message, ok: false }, null, 2)}\n`);
    process.exitCode = 1;
  }
}
