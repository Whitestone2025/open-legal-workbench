#!/usr/bin/env node
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { buildSyntheticOperation } from "../fixtures/synthetic/build-operation.mjs";
import { FirmOperationEngine } from "../runtime/operations/firm-operation-engine.mjs";

const index = process.argv.indexOf("--workspace");
assert.ok(index >= 0 && process.argv[index + 1] && !process.argv[index + 1].startsWith("--"), "usage: node scripts/demo-synthetic-case.mjs --workspace <dedicated-directory>");
assert.equal(process.argv.length, index + 2, "unsupported demo arguments");
const workspaceRoot = resolve(process.argv[index + 1]);
const engine = new FirmOperationEngine({ workspaceRoot, clock: () => new Date("2031-02-03T12:00:00.000Z") });
const first = await engine.run(buildSyntheticOperation());
const replay = await engine.run(buildSyntheticOperation());
process.stdout.write(`${JSON.stringify({ schemaVersion: "1.0", demo: "synthetic-professional-services", workspaceRoot, terminalState: first.state.status, stages: first.state.completedStages.length, notes: first.state.notes.length, events: first.state.events.length, artifacts: first.state.artifacts.length, rendered: first.state.artifacts.filter((item) => item.format).length, approvals: first.state.approvals.length, pendingApprovalId: first.state.approvals.at(-1).approvalId, receipts: first.receipts.length, externalEffects: first.state.externalEffects, replayAddedArtifacts: replay.state.artifacts.length - first.state.artifacts.length, replayAddedReceipts: replay.receipts.length - first.receipts.length, safeToInspect: true, safeToDeliver: false, ok: true }, null, 2)}\n`);
