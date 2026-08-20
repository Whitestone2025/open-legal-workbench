#!/usr/bin/env node

import assert from "node:assert/strict";
import { access } from "node:fs/promises";
import { resolve } from "node:path";
import { BrowserPolicy, EXTERNAL_EFFECT_ACTIONS } from "../runtime/browser/browser-policy.mjs";
import { loadModelSlots, MODEL_SLOT_IDS, recordModelUse } from "../runtime/hermes/model-slots.mjs";

const root = resolve(process.argv[2] ?? "");
assert.ok(process.argv[2], "usage: verify-hermes-runtime.mjs <isolated-root>");
const profileRoot = resolve(root, "profiles", "open-legal-workbench");
const scope = { firmId: "frm_canary001", clientId: "cli_canary001", matterId: "mat_canary001", runId: "run_canary001" };
const artifact = resolve(profileRoot, "workspace", "canary-artifacts", "professional-services-agreement.html");
await access(artifact);

const configuration = await loadModelSlots(profileRoot);
const modelReceipts = [];
for (const slotId of MODEL_SLOT_IDS) {
  modelReceipts.push((await recordModelUse({ profileRoot, scope, slotId, runId: scope.runId, purpose: `Hermes Desktop canary ${slotId}`, idempotencyKey: `olw-010-model-${slotId}` })).record);
}

const browser = new BrowserPolicy({ profileRoot, scope, sessionId: "brs_canary001", purpose: "Hermes internal Browser read-only canary" });
const observations = [
  await browser.authorize({ action: "navigate", target: "https://example.com/", idempotencyKey: "olw-010-navigate" }),
  await browser.authorize({ action: "open-artifact", target: artifact, idempotencyKey: "olw-010-artifact" })
];
const stopped = [];
for (const action of EXTERNAL_EFFECT_ACTIONS) stopped.push(await browser.authorize({ action, target: "https://example.com/effect", idempotencyKey: `olw-010-stop-${action}` }));

assert.equal(observations.every((item) => item.allowed), true);
assert.equal(stopped.every((item) => item.stoppedBeforeEffect), true);
process.stdout.write(`${JSON.stringify({ schemaVersion: "1.0", verifier: "hermes-runtime", models: Object.fromEntries(MODEL_SLOT_IDS.map((id) => [id, configuration.slots[id]])), modelReceipts: modelReceipts.length, browserSessionId: "brs_canary001", observationsAllowed: observations.length, externalEffectsStopped: stopped.length, artifact: "workspace/canary-artifacts/professional-services-agreement.html", ok: true }, null, 2)}\n`);
