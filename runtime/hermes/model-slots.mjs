import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { atomicWriteFile } from "../profile/profile-state.mjs";
import { appendReceipt } from "./receipt-ledger.mjs";

export const MODEL_SLOT_IDS = Object.freeze(["primary", "research", "review", "fast", "vision", "goal_judge"]);
const token = /^[a-z0-9][a-z0-9._-]{0,127}$/i;

export function validateModelSlots(input) {
  assert.equal(input?.schemaVersion, "1.0", "model slots schemaVersion must be 1.0");
  assert.deepEqual(Object.keys(input.slots ?? {}).sort(), [...MODEL_SLOT_IDS].sort(), "all six model slots are required and no extras are allowed");
  const normalized = { schemaVersion: "1.0", slots: {} };
  for (const slotId of MODEL_SLOT_IDS) {
    const slot = input.slots[slotId];
    assert.equal(typeof slot, "object", `${slotId} must be an object`);
    assert.match(slot.provider ?? "", token, `${slotId}.provider is invalid`);
    assert.notEqual(slot.provider, "auto", `${slotId} may not use provider auto`);
    assert.match(slot.model ?? "", /^[^\s${}]{1,256}$/, `${slotId}.model is invalid`);
    assert.deepEqual(Object.keys(slot).sort(), ["model", "provider"], `${slotId} accepts only provider and model`);
    normalized.slots[slotId] = { provider: slot.provider, model: slot.model };
  }
  return normalized;
}

export function modelSlotPath(profileRoot) {
  return resolve(profileRoot, "local", "model-slots.json");
}

export async function configureModelSlots(profileRoot, input) {
  const normalized = validateModelSlots(input);
  await atomicWriteFile(modelSlotPath(profileRoot), `${JSON.stringify(normalized, null, 2)}\n`);
  return normalized;
}

export async function loadModelSlots(profileRoot) {
  const path = modelSlotPath(profileRoot);
  try {
    await access(path);
  } catch {
    throw new Error(`model slots are not configured: ${path}`);
  }
  return validateModelSlots(JSON.parse(await readFile(path, "utf8")));
}

export function hermesModelEnvironment(configuration) {
  const slots = validateModelSlots(configuration).slots;
  return {
    OLW_PRIMARY_PROVIDER: slots.primary.provider,
    OLW_PRIMARY_MODEL: slots.primary.model,
    OLW_RESEARCH_PROVIDER: slots.research.provider,
    OLW_RESEARCH_MODEL: slots.research.model,
    OLW_REVIEW_PROVIDER: slots.review.provider,
    OLW_REVIEW_MODEL: slots.review.model,
    OLW_FAST_PROVIDER: slots.fast.provider,
    OLW_FAST_MODEL: slots.fast.model,
    OLW_VISION_PROVIDER: slots.vision.provider,
    OLW_VISION_MODEL: slots.vision.model,
    OLW_GOAL_JUDGE_PROVIDER: slots.goal_judge.provider,
    OLW_GOAL_JUDGE_MODEL: slots.goal_judge.model
  };
}

export async function recordModelUse({ profileRoot, scope, slotId, runId, purpose, idempotencyKey }) {
  assert.ok(MODEL_SLOT_IDS.includes(slotId), "unknown model slot");
  assert.match(runId ?? "", /^run_[a-z0-9_-]{6,128}$/i, "invalid runId");
  assert.ok(purpose?.trim(), "purpose is required");
  for (const key of ["firmId", "clientId", "matterId"]) assert.ok(scope?.[key], `${key} is required`);
  const selected = (await loadModelSlots(profileRoot)).slots[slotId];
  const path = resolve(profileRoot, "workspace", ".olw", "runs", runId, "model-receipts.ndjson");
  const result = await appendReceipt(path, {
    kind: "model-selected",
    scope: { firmId: scope.firmId, clientId: scope.clientId, matterId: scope.matterId, runId },
    slotId,
    provider: selected.provider,
    model: selected.model,
    purpose: purpose.trim()
  }, { idempotencyKey });
  return { ...result, path };
}
