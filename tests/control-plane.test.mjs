import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createLegalControlPlane } from "../runtime/core/legal-control-plane.mjs";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));

function expectCode(code) {
  return (error) => error?.code === code;
}

async function fixture() {
  let now = new Date("2030-01-01T10:00:00.000Z");
  const plane = await createLegalControlPlane({ clock: () => new Date(now) });
  const setNow = (value) => { now = new Date(value); };

  plane.createFirm({ firmId: "frm_alpha001", displayName: "Alpha Legal Studio" });
  plane.createClient({ firmId: "frm_alpha001", clientId: "cli_alpha001", displayName: "Synthetic Client Alpha" });
  plane.createMatter({ firmId: "frm_alpha001", clientId: "cli_alpha001", matterId: "mat_alpha001", title: "Synthetic Matter Alpha" });
  plane.createRun({ firmId: "frm_alpha001", clientId: "cli_alpha001", matterId: "mat_alpha001", runId: "run_alpha001", purpose: "Synthetic control-plane test", actorId: "operator-alpha" });

  plane.createFirm({ firmId: "frm_beta001", displayName: "Beta Legal Studio" });
  plane.createClient({ firmId: "frm_beta001", clientId: "cli_beta001", displayName: "Synthetic Client Beta" });
  plane.createMatter({ firmId: "frm_beta001", clientId: "cli_beta001", matterId: "mat_beta001", title: "Synthetic Matter Beta" });
  plane.createRun({ firmId: "frm_beta001", clientId: "cli_beta001", matterId: "mat_beta001", runId: "run_beta001", purpose: "Synthetic isolation test", actorId: "operator-beta" });

  return {
    plane,
    setNow,
    scopeA: { firmId: "frm_alpha001", clientId: "cli_alpha001", matterId: "mat_alpha001", runId: "run_alpha001" },
    scopeB: { firmId: "frm_beta001", clientId: "cli_beta001", matterId: "mat_beta001", runId: "run_beta001" }
  };
}

function requestApproval(plane, scope, artifact, version, overrides = {}) {
  return plane.approvals.request({
    scope,
    artifactId: artifact.artifactId,
    versionId: version.versionId,
    actionKind: "synthetic-test-effect",
    destination: { channel: "synthetic", recipient: "fixture-001" },
    preparedBy: "drafter-001",
    requestedBy: "controller-001",
    expiresAt: "2030-01-01T12:00:00.000Z",
    ...overrides
  });
}

function approve(plane, scope, approvalId, overrides = {}) {
  return plane.approvals.decide({ scope, approvalId, outcome: "approved", decidedBy: "reviewer-001", ...overrides });
}

test("control contracts and schemas are parseable and declare fail-closed invariants", async () => {
  const paths = [
    "contracts/domain/entities.json",
    "contracts/approvals/approval-binding.json",
    "contracts/execution/control-plane.json",
    "policies/authority.json",
    "schemas/domain/scope.schema.json",
    "schemas/domain/artifacts.schema.json",
    "schemas/control/approvals.schema.json",
    "schemas/control/effects-events.schema.json"
  ];
  const records = await Promise.all(paths.map(async (path) => JSON.parse(await readFile(resolve(root, path), "utf8"))));
  assert.equal(records.length, paths.length);
  assert.equal(records[3].default, "deny");
  assert.ok(records[0].invariants.includes("cross-scope-read-write-denied"));
  assert.equal(records[1].rules.approvalNeverExecutes, true);
  assert.ok(records[2].forbidden.includes("duplicate-effect-on-replay"));
});

test("context resolver enforces exact firm-client-matter-run relationships", async () => {
  const { plane, scopeA, scopeB } = await fixture();
  assert.deepEqual(plane.context.resolve(scopeA).scope, scopeA);
  assert.throws(() => plane.context.resolve({ ...scopeA, clientId: scopeB.clientId }), expectCode("SCOPE_RELATION_MISMATCH"));
  assert.throws(() => plane.context.resolve({ ...scopeA, matterId: scopeB.matterId }), expectCode("SCOPE_RELATION_MISMATCH"));
  assert.throws(() => plane.context.resolve({ ...scopeA, runId: scopeB.runId }), expectCode("SCOPE_RELATION_MISMATCH"));
  assert.throws(() => plane.context.resolve({ ...scopeA, extra: "not-allowed" }), expectCode("INVALID_SCOPE"));
});

test("artifact reads fail closed across matters", async () => {
  const { plane, scopeA, scopeB } = await fixture();
  const { artifact } = plane.createArtifact({ scope: scopeA, artifactId: "art_alpha001", versionId: "ver_alpha001", kind: "synthetic-memo", content: { text: "Alpha" }, createdBy: "drafter-001" });
  assert.equal(plane.store.findArtifact(scopeA, artifact.artifactId).artifactId, artifact.artifactId);
  assert.throws(() => plane.store.findArtifact(scopeB, artifact.artifactId), expectCode("SCOPE_MISMATCH"));
});

test("artifact versions are immutable and identical content is idempotent", async () => {
  const { plane, scopeA } = await fixture();
  const first = plane.createArtifact({ scope: scopeA, artifactId: "art_alpha002", versionId: "ver_alpha002", kind: "synthetic-draft", content: { clauses: ["one"] }, createdBy: "drafter-001" });
  const eventsBefore = plane.store.events(scopeA).length;
  const repeated = plane.addArtifactVersion({ scope: scopeA, artifactId: first.artifact.artifactId, versionId: "ver_unused001", content: { clauses: ["one"] }, createdBy: "drafter-001" });
  assert.equal(repeated.changed, false);
  assert.equal(repeated.version.versionId, first.version.versionId);
  assert.equal(plane.store.events(scopeA).length, eventsBefore);
  const second = plane.addArtifactVersion({ scope: scopeA, artifactId: first.artifact.artifactId, versionId: "ver_alpha003", content: { clauses: ["one", "two"] }, createdBy: "drafter-001" });
  assert.equal(second.changed, true);
  assert.equal(second.version.versionNumber, 2);
  assert.equal(Object.isFrozen(second.version), true);
  assert.equal(first.version.versionNumber, 1);
});

test("events are append-only, immutable and hash chained", async () => {
  const { plane, scopeA } = await fixture();
  plane.createArtifact({ scope: scopeA, artifactId: "art_alpha004", versionId: "ver_alpha004", kind: "synthetic-note", content: { text: "Trace me" }, createdBy: "drafter-001" });
  const events = plane.store.events(scopeA);
  assert.ok(events.length >= 2);
  assert.equal(events[0].sequence, 1);
  assert.equal(events[1].previousHash, events[0].eventHash);
  assert.equal(plane.store.verifyEventChain(scopeA), true);
  assert.equal(Object.isFrozen(events), true);
  assert.throws(() => { events[0].type = "changed"; }, TypeError);
});

test("approval is exact, immutable, separate and never executes by itself", async () => {
  const { plane, scopeA } = await fixture();
  const { artifact, version } = plane.createArtifact({ scope: scopeA, artifactId: "art_alpha005", versionId: "ver_alpha005", kind: "synthetic-letter", content: { text: "Approved text" }, createdBy: "drafter-001" });
  const request = requestApproval(plane, scopeA, artifact, version);
  assert.equal(plane.store.counts().receipts, 0);
  assert.throws(() => approve(plane, scopeA, request.approvalId, { decidedBy: "drafter-001" }), expectCode("SELF_APPROVAL_FORBIDDEN"));
  assert.throws(() => approve(plane, scopeA, request.approvalId, { decidedBy: "controller-001" }), expectCode("SELF_APPROVAL_FORBIDDEN"));
  const decision = approve(plane, scopeA, request.approvalId);
  assert.equal(decision.outcome, "approved");
  assert.equal(plane.store.counts().receipts, 0, "approval must not execute an effect");
  assert.throws(() => approve(plane, scopeA, request.approvalId, { decidedBy: "reviewer-002" }), expectCode("APPROVAL_ALREADY_DECIDED"));
});

test("rejected or unknown actions never produce an executable action", async () => {
  const { plane, scopeA } = await fixture();
  const { artifact, version } = plane.createArtifact({ scope: scopeA, artifactId: "art_alpha006", versionId: "ver_alpha006", kind: "synthetic-letter", content: { text: "No" }, createdBy: "drafter-001" });
  assert.throws(() => requestApproval(plane, scopeA, artifact, version, { actionKind: "unknown-effect" }), expectCode("ACTION_DENIED"));
  assert.throws(() => requestApproval(plane, scopeA, artifact, version, { actionKind: "email-draft" }), expectCode("APPROVAL_NOT_APPLICABLE"));
  const request = requestApproval(plane, scopeA, artifact, version);
  plane.approvals.decide({ scope: scopeA, approvalId: request.approvalId, outcome: "rejected", decidedBy: "reviewer-001" });
  assert.throws(() => plane.createExternalAction({ scope: scopeA, approvalId: request.approvalId, requestedBy: "controller-002" }), expectCode("APPROVAL_NOT_APPROVED"));
});

test("controlled external effect executes once with readback and replay receipt", async () => {
  const { plane, scopeA } = await fixture();
  const { artifact, version } = plane.createArtifact({ scope: scopeA, artifactId: "art_alpha007", versionId: "ver_alpha007", kind: "synthetic-letter", content: { text: "Execute once" }, createdBy: "drafter-001" });
  const request = requestApproval(plane, scopeA, artifact, version);
  approve(plane, scopeA, request.approvalId);
  const action = plane.createExternalAction({ scope: scopeA, approvalId: request.approvalId, requestedBy: "controller-002" });
  assert.equal(plane.createExternalAction({ scope: scopeA, approvalId: request.approvalId, requestedBy: "controller-003" }).actionId, action.actionId);
  let executions = 0;
  plane.executors.register({
    executorId: "synthetic-executor",
    kinds: ["synthetic-test-effect"],
    supportsIdempotency: true,
    execute: async ({ idempotencyKey }) => {
      executions += 1;
      await Promise.resolve();
      return { externalReference: `synthetic-ref-${idempotencyKey.slice(0, 8)}` };
    },
    readback: async ({ idempotencyKey }) => ({ verified: true, observedKey: idempotencyKey })
  });
  const [first, concurrent] = await Promise.all([
    plane.executors.execute(action, { executorId: "synthetic-executor", actorId: "executor-actor-001" }),
    plane.executors.execute(action, { executorId: "synthetic-executor", actorId: "executor-actor-001" })
  ]);
  const replay = await plane.executors.execute(action, { executorId: "synthetic-executor", actorId: "executor-actor-001" });
  assert.equal(executions, 1);
  assert.equal(first.replayed, false);
  assert.equal(concurrent.replayed, true);
  assert.equal(replay.replayed, true);
  assert.equal(first.receipt.receiptId, replay.receipt.receiptId);
  assert.equal(first.receipt.verified, true);
  assert.equal(plane.store.counts().receipts, 1);
  assert.equal(JSON.stringify(first.receipt).includes("synthetic-ref-"), false, "receipt must hash the external reference");
});

test("material change makes a previously approved action stale", async () => {
  const { plane, scopeA } = await fixture();
  const first = plane.createArtifact({ scope: scopeA, artifactId: "art_alpha008", versionId: "ver_alpha008", kind: "synthetic-letter", content: { text: "Version one" }, createdBy: "drafter-001" });
  const request = requestApproval(plane, scopeA, first.artifact, first.version);
  approve(plane, scopeA, request.approvalId);
  const action = plane.createExternalAction({ scope: scopeA, approvalId: request.approvalId, requestedBy: "controller-002" });
  plane.addArtifactVersion({ scope: scopeA, artifactId: first.artifact.artifactId, versionId: "ver_alpha009", content: { text: "Version two" }, createdBy: "drafter-002" });
  let executions = 0;
  plane.executors.register({ executorId: "stale-executor", kinds: ["synthetic-test-effect"], supportsIdempotency: true, execute: async () => { executions += 1; return { externalReference: "must-not-run" }; }, readback: async () => ({ verified: true }) });
  await assert.rejects(plane.executors.execute(action, { executorId: "stale-executor", actorId: "executor-actor-002" }), expectCode("STALE_APPROVAL"));
  assert.equal(executions, 0);
});

test("identical content does not invalidate an exact approval", async () => {
  const { plane, scopeA } = await fixture();
  const first = plane.createArtifact({ scope: scopeA, artifactId: "art_alpha010", versionId: "ver_alpha010", kind: "synthetic-letter", content: { text: "Stable" }, createdBy: "drafter-001" });
  const request = requestApproval(plane, scopeA, first.artifact, first.version);
  approve(plane, scopeA, request.approvalId);
  const unchanged = plane.addArtifactVersion({ scope: scopeA, artifactId: first.artifact.artifactId, versionId: "ver_unused002", content: { text: "Stable" }, createdBy: "drafter-002" });
  assert.equal(unchanged.changed, false);
  const action = plane.createExternalAction({ scope: scopeA, approvalId: request.approvalId, requestedBy: "controller-002" });
  plane.executors.register({ executorId: "stable-executor", kinds: ["synthetic-test-effect"], supportsIdempotency: true, execute: async () => ({ externalReference: "stable-effect" }), readback: async () => ({ verified: true }) });
  assert.equal((await plane.executors.execute(action, { executorId: "stable-executor", actorId: "executor-actor-003" })).receipt.verified, true);
});

test("expired approval and destination tampering fail before execution", async () => {
  const { plane, scopeA, setNow } = await fixture();
  const first = plane.createArtifact({ scope: scopeA, artifactId: "art_alpha011", versionId: "ver_alpha011", kind: "synthetic-letter", content: { text: "Timed" }, createdBy: "drafter-001" });
  const request = requestApproval(plane, scopeA, first.artifact, first.version, { expiresAt: "2030-01-01T10:05:00.000Z" });
  approve(plane, scopeA, request.approvalId);
  const action = plane.createExternalAction({ scope: scopeA, approvalId: request.approvalId, requestedBy: "controller-002" });
  plane.executors.register({ executorId: "timed-executor", kinds: ["synthetic-test-effect"], supportsIdempotency: true, execute: async () => ({ externalReference: "timed-effect" }), readback: async () => ({ verified: true }) });
  await assert.rejects(plane.executors.execute({ ...action, destination: { channel: "different" } }, { executorId: "timed-executor", actorId: "executor-actor-004" }), expectCode("ACTION_INTEGRITY_FAILURE"));
  setNow("2030-01-01T10:06:00.000Z");
  await assert.rejects(plane.executors.execute(action, { executorId: "timed-executor", actorId: "executor-actor-004" }), expectCode("APPROVAL_EXPIRED"));
});

test("human-only action remains non-executable even after approval", async () => {
  const { plane, scopeA } = await fixture();
  const first = plane.createArtifact({ scope: scopeA, artifactId: "art_alpha012", versionId: "ver_alpha012", kind: "synthetic-letter", content: { text: "Human delivery" }, createdBy: "drafter-001" });
  const request = requestApproval(plane, scopeA, first.artifact, first.version, { actionKind: "delivery" });
  approve(plane, scopeA, request.approvalId);
  const action = plane.createExternalAction({ scope: scopeA, approvalId: request.approvalId, requestedBy: "controller-002" });
  let executions = 0;
  plane.executors.register({ executorId: "delivery-executor", kinds: ["delivery"], supportsIdempotency: true, execute: async () => { executions += 1; return { externalReference: "forbidden" }; }, readback: async () => ({ verified: true }) });
  await assert.rejects(plane.executors.execute(action, { executorId: "delivery-executor", actorId: "executor-actor-005" }), expectCode("HUMAN_ONLY"));
  assert.equal(executions, 0);
  const observed = await plane.executors.recordObservedHumanEffect(action, {
    observedBy: "human-operator-005",
    externalReference: "synthetic-human-delivery-reference",
    readback: { verified: true, evidence: "synthetic-readback" }
  });
  const replay = await plane.executors.recordObservedHumanEffect(action, {
    observedBy: "human-operator-005",
    externalReference: "synthetic-human-delivery-reference",
    readback: { verified: true, evidence: "synthetic-readback" }
  });
  assert.equal(observed.receipt.verified, true);
  assert.equal(observed.replayed, false);
  assert.equal(replay.replayed, true);
  assert.equal(replay.receipt.receiptId, observed.receipt.receiptId);
});

test("role-like actor name does not grant executor authority or self-approval", async () => {
  const { plane, scopeA } = await fixture();
  const first = plane.createArtifact({ scope: scopeA, artifactId: "art_alpha013", versionId: "ver_alpha013", kind: "synthetic-letter", content: { text: "No implicit authority" }, createdBy: "senior-reviewer" });
  const request = requestApproval(plane, scopeA, first.artifact, first.version, { preparedBy: "senior-reviewer", requestedBy: "controller-009" });
  assert.throws(() => approve(plane, scopeA, request.approvalId, { decidedBy: "senior-reviewer" }), expectCode("SELF_APPROVAL_FORBIDDEN"));
  approve(plane, scopeA, request.approvalId, { decidedBy: "reviewer-009" });
  const action = plane.createExternalAction({ scope: scopeA, approvalId: request.approvalId, requestedBy: "controller-010" });
  await assert.rejects(plane.executors.execute(action, { executorId: "senior-reviewer", actorId: "senior-reviewer" }), expectCode("EXECUTOR_NOT_REGISTERED"));
});

test("executor must be idempotent, capable and separate from workflow actors", async () => {
  const { plane, scopeA } = await fixture();
  const first = plane.createArtifact({ scope: scopeA, artifactId: "art_alpha014", versionId: "ver_alpha014", kind: "synthetic-letter", content: { text: "Bound executor" }, createdBy: "drafter-001" });
  const request = requestApproval(plane, scopeA, first.artifact, first.version);
  approve(plane, scopeA, request.approvalId);
  const action = plane.createExternalAction({ scope: scopeA, approvalId: request.approvalId, requestedBy: "controller-002" });
  assert.throws(() => plane.executors.register({ executorId: "unsafe-executor", kinds: ["synthetic-test-effect"], supportsIdempotency: false, execute: async () => ({}), readback: async () => ({}) }), expectCode("EXECUTOR_NOT_IDEMPOTENT"));
  plane.executors.register({ executorId: "wrong-capability", kinds: ["another-effect"], supportsIdempotency: true, execute: async () => ({ externalReference: "no" }), readback: async () => ({ verified: true }) });
  await assert.rejects(plane.executors.execute(action, { executorId: "wrong-capability", actorId: "executor-actor-006" }), expectCode("EXECUTOR_CAPABILITY_DENIED"));
  plane.executors.register({ executorId: "separation-executor", kinds: ["synthetic-test-effect"], supportsIdempotency: true, execute: async () => ({ externalReference: "no" }), readback: async () => ({ verified: true }) });
  await assert.rejects(plane.executors.execute(action, { executorId: "separation-executor", actorId: "reviewer-001" }), expectCode("EXECUTOR_SEPARATION_REQUIRED"));
});

test("approval and execution cannot cross matter scope", async () => {
  const { plane, scopeA, scopeB } = await fixture();
  const first = plane.createArtifact({ scope: scopeA, artifactId: "art_alpha015", versionId: "ver_alpha015", kind: "synthetic-letter", content: { text: "Scoped" }, createdBy: "drafter-001" });
  const request = requestApproval(plane, scopeA, first.artifact, first.version);
  assert.throws(() => approve(plane, scopeB, request.approvalId), expectCode("SCOPE_MISMATCH"));
  approve(plane, scopeA, request.approvalId);
  const action = plane.createExternalAction({ scope: scopeA, approvalId: request.approvalId, requestedBy: "controller-002" });
  let executions = 0;
  plane.executors.register({ executorId: "scope-executor", kinds: ["synthetic-test-effect"], supportsIdempotency: true, execute: async () => { executions += 1; return { externalReference: "scoped-effect" }; }, readback: async () => ({ verified: true }) });
  await assert.rejects(plane.executors.execute({ ...action, scope: scopeB }, { executorId: "scope-executor", actorId: "executor-actor-007" }), expectCode("SCOPE_MISMATCH"));
  assert.equal(executions, 0);
});

test("unverified readback prevents a success receipt", async () => {
  const { plane, scopeA } = await fixture();
  const first = plane.createArtifact({ scope: scopeA, artifactId: "art_alpha016", versionId: "ver_alpha016", kind: "synthetic-letter", content: { text: "Read back" }, createdBy: "drafter-001" });
  const request = requestApproval(plane, scopeA, first.artifact, first.version);
  approve(plane, scopeA, request.approvalId);
  const action = plane.createExternalAction({ scope: scopeA, approvalId: request.approvalId, requestedBy: "controller-002" });
  plane.executors.register({ executorId: "unverified-executor", kinds: ["synthetic-test-effect"], supportsIdempotency: true, execute: async () => ({ externalReference: "ambiguous-effect" }), readback: async () => ({ verified: false }) });
  await assert.rejects(plane.executors.execute(action, { executorId: "unverified-executor", actorId: "executor-actor-008" }), expectCode("READBACK_FAILED"));
  assert.equal(plane.store.counts().receipts, 0);
});
