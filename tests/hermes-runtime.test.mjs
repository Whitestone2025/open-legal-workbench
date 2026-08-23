import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import test from "node:test";
import { BrowserPolicy, EXTERNAL_EFFECT_ACTIONS } from "../runtime/browser/browser-policy.mjs";
import { DESKTOP_TECHNICAL_NAME, desktopEnvironment, desktopPaths, doctorUpstreamDesktop, pinDesktopProfile } from "../runtime/hermes/desktop-profile.mjs";
import { isolatedProcessEnvironment } from "../runtime/hermes/environment-policy.mjs";
import { configureModelSlots, hermesModelEnvironment, loadModelSlots, recordModelUse, validateModelSlots } from "../runtime/hermes/model-slots.mjs";
import { readReceiptLedger } from "../runtime/hermes/receipt-ledger.mjs";

const slotIds = ["primary", "research", "review", "fast", "vision", "goal_judge"];
const slots = {
  schemaVersion: "1.0",
  slots: Object.fromEntries(slotIds.map((id) => [id, { provider: "fixture-provider", model: `fixture/${id}` }]))
};
const scope = { firmId: "frm_fixture1", clientId: "cli_fixture1", matterId: "mat_fixture1", runId: "run_fixture1" };

async function sandbox() {
  const root = await mkdtemp(resolve(tmpdir(), "olw-hermes-runtime-"));
  const profileRoot = resolve(root, "profiles", "open-legal-workbench");
  await mkdir(resolve(profileRoot, "workspace", "artifacts"), { recursive: true });
  await mkdir(resolve(profileRoot, "local"), { recursive: true });
  await mkdir(resolve(profileRoot, "browser"), { recursive: true });
  await mkdir(resolve(profileRoot, "home"), { recursive: true });
  await writeFile(resolve(profileRoot, ".olw-install.json"), "{}\n");
  await configureModelSlots(profileRoot, slots);
  return { root, profileRoot };
}

test("six explicit model slots reject auto, omissions, extras and secret-shaped fields", () => {
  assert.deepEqual(validateModelSlots(slots), slots);
  assert.throws(() => validateModelSlots({ ...slots, slots: { ...slots.slots, primary: { provider: "auto", model: "fixture" } } }), /may not use provider auto/);
  const missing = structuredClone(slots); delete missing.slots.review;
  assert.throws(() => validateModelSlots(missing), /all six model slots/);
  const extraField = structuredClone(slots); extraField.slots.primary.credentialHint = "not-allowed";
  assert.throws(() => validateModelSlots(extraField), /accepts only provider and model/);
});

test("configured slot environment is exact and every effective selection is hash-chained and idempotent", async () => {
  const box = await sandbox();
  try {
    assert.deepEqual(await loadModelSlots(box.profileRoot), slots);
    const environment = hermesModelEnvironment(slots);
    assert.equal(environment.OLW_PRIMARY_PROVIDER, "fixture-provider");
    assert.equal(environment.OLW_REVIEW_MODEL, "fixture/review");
    const first = await recordModelUse({ profileRoot: box.profileRoot, scope, slotId: "research", runId: scope.runId, purpose: "synthetic authority retrieval", idempotencyKey: "model-fixture-1" });
    const replay = await recordModelUse({ profileRoot: box.profileRoot, scope, slotId: "research", runId: scope.runId, purpose: "synthetic authority retrieval", idempotencyKey: "model-fixture-1" });
    assert.equal(first.replayed, false);
    assert.equal(replay.replayed, true);
    assert.equal(first.record.receiptHash, replay.record.receiptHash);
    const ledger = await readReceiptLedger(first.path);
    assert.equal(ledger.length, 1);
    assert.equal(ledger[0].provider, "fixture-provider");
    assert.equal(ledger[0].model, "fixture/research");
  } finally { await rm(box.root, { recursive: true, force: true }); }
});

test("Browser sessions are bound to exact scope and redact query strings from receipts", async () => {
  const box = await sandbox();
  try {
    const browser = new BrowserPolicy({ profileRoot: box.profileRoot, scope, sessionId: "brs_fixture1", purpose: "read synthetic public source" });
    const allowed = await browser.authorize({ action: "navigate", target: "https://example.com/legal?view=must-not-persist#fragment", idempotencyKey: "nav-1" });
    assert.equal(allowed.allowed, true);
    assert.equal(JSON.stringify(allowed).includes("must-not-persist"), false);
    const rebound = new BrowserPolicy({ profileRoot: box.profileRoot, scope: { ...scope, matterId: "mat_fixture2" }, sessionId: "brs_fixture1", purpose: "read synthetic public source" });
    await assert.rejects(rebound.initialize(), /cannot be rebound/);
  } finally { await rm(box.root, { recursive: true, force: true }); }
});

test("Browser opens only isolated artifacts and stops every external effect before execution", async () => {
  const box = await sandbox();
  try {
    const artifact = resolve(box.profileRoot, "workspace", "artifacts", "synthetic-agreement.html");
    await writeFile(artifact, "<h1>Synthetic agreement</h1>\n");
    const browser = new BrowserPolicy({ profileRoot: box.profileRoot, scope, sessionId: "brs_fixture2", purpose: "inspect rendered artifact" });
    assert.equal((await browser.authorize({ action: "open-artifact", target: artifact, idempotencyKey: "artifact-1" })).allowed, true);
    await assert.rejects(browser.authorize({ action: "open-artifact", target: resolve(box.root, "outside.html") }), /inside the isolated workspace/);
    for (const action of EXTERNAL_EFFECT_ACTIONS) {
      const result = await browser.authorize({ action, target: "https://example.com/effect?private=value", idempotencyKey: `effect-${action}` });
      assert.equal(result.allowed, false);
      assert.equal(result.stoppedBeforeEffect, true);
      assert.equal(result.receipt.decision, "stop-before-effect");
    }
    const receipts = await readReceiptLedger(browser.receiptPath);
    assert.equal(receipts.length, 1 + EXTERNAL_EFFECT_ACTIONS.length);
    assert.equal(JSON.stringify(receipts).includes("private=value"), false);
  } finally { await rm(box.root, { recursive: true, force: true }); }
});

test("Desktop environment pins profile, home, userData, workspace, source and models", async () => {
  const box = await sandbox();
  const upstreamBase = await mkdtemp(resolve(tmpdir(), "olw-upstream-app-"));
  try {
    const hermesSource = resolve(box.root, "upstream-hermes");
    await mkdir(resolve(hermesSource, "hermes_cli"), { recursive: true });
    const environment = await desktopEnvironment({ root: box.root, hermesSource });
    const paths = desktopPaths(box.root);
    assert.equal(environment.HERMES_HOME, box.profileRoot);
    assert.equal(environment.HOME, resolve(box.profileRoot, "home"));
    assert.equal(environment.HERMES_DESKTOP_USER_DATA_DIR, paths.userData);
    assert.equal(environment.HERMES_DESKTOP_CWD, resolve(box.profileRoot, "workspace"));
    assert.equal(environment.HERMES_DESKTOP_HERMES_ROOT, hermesSource);
    assert.equal(environment.HERMES_DESKTOP_APP_NAME, "Open Legal Workbench");
    assert.equal(environment.OLW_GOAL_JUDGE_MODEL, "fixture/goal_judge");
    assert.equal(Object.values(environment).some((value) => String(value).includes(".hermes-welaw")), false);
    assert.equal(DESKTOP_TECHNICAL_NAME, "Hermes", "Electron helper resolution requires the upstream technical name");

    const app = resolve(upstreamBase, "Hermes.app");
    await mkdir(resolve(app, "Contents", "Resources"), { recursive: true });
    await mkdir(resolve(app, "Contents", "MacOS"), { recursive: true });
    await writeFile(resolve(app, "Contents", "Info.plist"), "fixture\n");
    await writeFile(resolve(app, "Contents", "Resources", "app.asar"), "fixture payload\n");
    await writeFile(resolve(app, "Contents", "MacOS", "Hermes"), "fixture executable\n");
    await pinDesktopProfile(paths);
    const upstream = await doctorUpstreamDesktop({ root: box.root, appSource: app, hermesSource });
    assert.equal(upstream.ok, true);
    assert.equal(upstream.mode, "upstream-mounted");
    assert.equal(upstream.userData, paths.userData);
  } finally {
    await rm(box.root, { recursive: true, force: true });
    await rm(upstreamBase, { recursive: true, force: true });
  }
});

test("Desktop subprocess environment drops unrelated credentials and blocks Google secrets", () => {
  const result = isolatedProcessEnvironment({ PATH: "/bin", LANG: "en_US.UTF-8", OPENROUTER_API_KEY: "fixture", RANDOM_TOKEN: "fixture", OLW_GOG_KEYRING_PASSWORD: "fixture", GOOGLE_APPLICATION_CREDENTIALS: "/fake/creds.json" }, { HERMES_HOME: "/isolated/profile" });
  assert.equal(result.PATH, "/bin");
  assert.equal(result.HERMES_HOME, "/isolated/profile");
  assert.equal(Object.hasOwn(result, "OLW_GOG_KEYRING_PASSWORD"), false);
  assert.equal(Object.hasOwn(result, "GOOGLE_APPLICATION_CREDENTIALS"), false);
  assert.equal(Object.hasOwn(result, "OPENROUTER_API_KEY"), false);
  assert.equal(Object.hasOwn(result, "RANDOM_TOKEN"), false);
});
