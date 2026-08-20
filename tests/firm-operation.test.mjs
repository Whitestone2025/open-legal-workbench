import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import test from "node:test";
import operation from "../fixtures/synthetic/operation.json" with { type: "json" };
import agreement from "../fixtures/synthetic/documents/professional-services-agreement.json" with { type: "json" };
import statement from "../fixtures/synthetic/documents/statement-of-work.json" with { type: "json" };
import { FirmOperationEngine } from "../runtime/operations/firm-operation-engine.mjs";

function input(overrides = {}) {
  const scope = operation.scope;
  return {
    scope,
    firm: { firmId: scope.firmId, displayName: "Example Legal Practice", storageMode: "local" },
    client: { firmId: scope.firmId, clientId: scope.clientId, displayName: "Example Client Company" },
    conflict: operation.conflict,
    engagement: operation.engagement,
    matter: { ...scope, title: "Synthetic Professional Services Matter" },
    original: { bytes: Buffer.from("Synthetic client instructions. No real legal facts."), mediaType: "text/plain", sourceName: "synthetic-instructions.txt", observedAt: "2031-02-03T10:00:00.000Z" },
    intake: { extractedFacts: [{ factId: "fact_demo001", text: "A synthetic document package was requested.", source: "synthetic-instructions.txt" }], missing: ["Real jurisdiction", "Real party identity", "Qualified-lawyer instructions"] },
    research: { status: "cannot_assess", question: "Which substantive law applies?", propositions: [], authorities: [], reason: "XX-DEMO is synthetic and no legal authority may be inferred." },
    documents: [agreement, statement],
    consistencyKeys: ["providerName", "clientName", "effectiveDate", "currency", "fixedFee"],
    review: { status: "review-complete", findings: [], limitations: ["Synthetic jurisdiction", "No substantive legal approval"] },
    delivery: { channel: "email-draft", recipient: "client@example.invalid", packageName: "Synthetic professional services package" },
    actors: operation.actors,
    ...overrides
  };
}

test("complete supervised firm operation reaches prepared delivery with no external effect", async () => {
  const workspaceRoot = await mkdtemp(resolve(tmpdir(), "olw-operation-"));
  const clock = () => new Date("2031-02-03T12:00:00.000Z");
  const engine = new FirmOperationEngine({ workspaceRoot, clock });
  const first = await engine.run(input());
  assert.equal(first.replayed, false);
  assert.equal(first.state.status, "awaiting-professional-approval");
  assert.deepEqual(first.state.completedStages, ["firm", "client", "conflict", "engagement", "matter", "ingest", "research", "draft", "review", "render", "delivery-plan"]);
  assert.equal(first.state.notes.length, 11);
  assert.equal(first.state.events.length, 11);
  assert.equal(first.receipts.length, 11);
  assert.equal(first.state.approvals.length, 3);
  assert.equal(first.state.approvals.at(-1).outcome, "pending");
  assert.equal(first.state.artifacts.length, 25);
  assert.equal(first.state.externalEffects, 0);
  const delivery = first.state.artifacts.find((item) => item.stage === "delivery-plan");
  assert.ok(delivery);
  const replay = await engine.run(input());
  assert.equal(replay.replayed, true);
  assert.equal(replay.receipts.length, 11);
  assert.equal(replay.state.artifacts.length, 25);
});

test("conflict, engagement, independent review and input binding fail closed", async () => {
  for (const mutation of [
    { conflict: { ...operation.conflict, outcome: "pending" }, code: "CONFLICT_NOT_CLEARED" },
    { engagement: { ...operation.engagement, outcome: "pending" }, code: "ENGAGEMENT_NOT_ACCEPTED" },
    { actors: { ...operation.actors, reviewer: operation.actors.drafter }, code: "INDEPENDENT_REVIEW_REQUIRED" }
  ]) {
    const workspaceRoot = await mkdtemp(resolve(tmpdir(), "olw-operation-gate-"));
    const engine = new FirmOperationEngine({ workspaceRoot });
    await assert.rejects(() => engine.run(input({ [Object.keys(mutation)[0]]: Object.values(mutation)[0] })), { code: mutation.code });
  }
  const workspaceRoot = await mkdtemp(resolve(tmpdir(), "olw-operation-binding-"));
  const engine = new FirmOperationEngine({ workspaceRoot, clock: () => new Date("2031-02-03T12:00:00.000Z") });
  await engine.run(input());
  await assert.rejects(() => engine.run(input({ delivery: { ...input().delivery, recipient: "other@example.invalid" } })), { code: "OPERATION_INPUT_CONFLICT" });
});

test("rendered package contains two formats plus manifests per document and remains matter scoped", async () => {
  const workspaceRoot = await mkdtemp(resolve(tmpdir(), "olw-operation-render-"));
  const engine = new FirmOperationEngine({ workspaceRoot, clock: () => new Date("2031-02-03T12:00:00.000Z") });
  const result = await engine.run(input());
  const rendered = result.state.artifacts.filter((item) => item.format);
  assert.equal(rendered.length, 8);
  assert.deepEqual([...new Set(rendered.map((item) => item.format))].sort(), ["docx", "html", "manifest", "pdf"]);
  assert.equal(rendered.every((item) => item.blobId.startsWith("blb_") && /^[a-f0-9]{64}$/.test(item.sha256)), true);
  assert.match(await readFile(resolve(workspaceRoot, ".olw", "operations", (await import("../runtime/core/canonical-json.mjs")).hashCanonical(operation.scope), "state.json"), "utf8"), /awaiting-professional-approval/);
});
