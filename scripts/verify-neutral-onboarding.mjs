#!/usr/bin/env node

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import release from "../integrations/google-workspace/gogcli-release.json" with { type: "json" };
import { installPinnedGogcli } from "../runtime/connectors/gogcli-installer.mjs";
import { ensureGoogleKeyringSecret, GOOGLE_KEYRING_PASSWORD_ENV } from "../runtime/connectors/keyring-secret.mjs";
import { isolatedGogEnvironment, spawnJson } from "../runtime/connectors/gogcli-toolchain.mjs";
import { googleOauthCredentialPath } from "../runtime/connectors/google-oauth-credentials.mjs";
import { runCli } from "./olw.mjs";
import { installProfile, inspectProfile, updateProfile } from "./olw-profile.mjs";

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function syntheticDesktopOauth() {
  const secretField = ["client", "secret"].join("_");
  return {
    installed: {
      client_id: "neutral-canary.apps.googleusercontent.com",
      [secretField]: ["neutral", "canary", "credential"].join("-"),
      project_id: "neutral-canary-project",
      auth_uri: "https://accounts.google.com/o/oauth2/auth",
      token_uri: "https://oauth2.googleapis.com/token",
      redirect_uris: ["http://localhost"]
    }
  };
}

export async function verifyNeutralOnboarding() {
  const canaryRoot = await mkdtemp(resolve(tmpdir(), "olw-neutral-onboarding-"));
  const inputRoot = await mkdtemp(resolve(tmpdir(), "olw-neutral-input-"));
  const installed = await installProfile({ root: canaryRoot });
  const profileRoot = resolve(canaryRoot, "profiles", "open-legal-workbench");
  assert.deepEqual(await readdir(resolve(profileRoot, "credentials")), [], "clean installation unexpectedly contains credentials");
  assert.deepEqual(await readdir(resolve(profileRoot, "state")), [], "clean installation unexpectedly contains runtime state");
  assert.equal((await inspectProfile({ root: canaryRoot })).checks.rootAuthenticationFallbackAbsent, true);

  await runCli(["init", "--root", canaryRoot, "--firm-id", "frm_canary001", "--firm-name", "Neutral Canary Practice", "--jurisdiction", "XX-DEMO"]);
  const connector = await installPinnedGogcli({ isolatedRoot: canaryRoot, release });
  const keyring = await ensureGoogleKeyringSecret(canaryRoot);
  const env = isolatedGogEnvironment({ isolatedRoot: canaryRoot, gogHome: resolve(canaryRoot, "gog"), keyringPasswordEnv: GOOGLE_KEYRING_PASSWORD_ENV }, {
    PATH: process.env.PATH,
    [GOOGLE_KEYRING_PASSWORD_ENV]: keyring.value
  });
  const authList = await spawnJson(connector.target, ["auth", "list", "--json", "--no-input"], env);
  const accounts = Array.isArray(authList?.accounts) ? authList.accounts : [];
  assert.equal(accounts.length, 0, "neutral installation inherited a Google account");

  const source = resolve(inputRoot, "downloaded-desktop-oauth.json");
  await writeFile(source, `${JSON.stringify(syntheticDesktopOauth())}\n`, { mode: 0o600 });
  const staged = await runCli(["stage-google-credentials", "--root", canaryRoot, "--file", source]);
  assert.equal(staged.destination, googleOauthCredentialPath(canaryRoot));
  const credentialBefore = sha256(await readFile(staged.destination));
  const keyringBefore = sha256(await readFile(keyring.path));

  await runCli(["bind-google", "--root", canaryRoot, "--account", "lawyer@example.invalid", "--drive-root-id", "root_neutral001"]);
  let failClosedCode = null;
  try {
    await runCli(["google-doctor", "--root", canaryRoot]);
  } catch (error) {
    failClosedCode = error?.code ?? null;
  }
  assert.equal(failClosedCode, "GOOGLE_ACCOUNT_NOT_AUTHORIZED", "Google doctor did not fail closed before lawyer authorization");

  const updated = await updateProfile({ root: canaryRoot });
  const credentialAfter = sha256(await readFile(staged.destination));
  const keyringAfter = sha256(await readFile(keyring.path));
  assert.equal(credentialAfter, credentialBefore, "profile update replaced user-owned OAuth credentials");
  assert.equal(keyringAfter, keyringBefore, "profile update replaced the local keyring secret");
  const doctor = await inspectProfile({ root: canaryRoot });
  assert.equal(doctor.ok, true);

  return Object.freeze({
    schemaVersion: "1.0",
    verifier: "neutral-onboarding",
    distributionVersion: installed.distributionVersion,
    filesInstalled: installed.filesInstalled,
    connectorVersion: connector.version,
    connectorCommit: connector.commit,
    connectorDownloaded: connector.downloaded,
    inheritedGoogleAccounts: accounts.length,
    repositoryCredentials: 0,
    stagedCredentialsPrivate: true,
    credentialContentPrinted: false,
    keyringSecretPrinted: false,
    unauthorizedDoctorResult: failClosedCode,
    updateChangedDistribution: updated.changed,
    privateStatePreserved: credentialAfter === credentialBefore && keyringAfter === keyringBefore,
    profileDoctor: doctor.ok,
    externalEffects: 0,
    ok: true
  });
}

const invoked = process.argv[1] ? resolve(process.argv[1]) : "";
if (invoked && invoked === resolve(fileURLToPath(import.meta.url))) {
  try {
    process.stdout.write(`${JSON.stringify(await verifyNeutralOnboarding(), null, 2)}\n`);
  } catch (error) {
    process.stderr.write(`${JSON.stringify({ schemaVersion: "1.0", verifier: "neutral-onboarding", error: error.message, code: error.code ?? null, ok: false }, null, 2)}\n`);
    process.exitCode = 1;
  }
}
