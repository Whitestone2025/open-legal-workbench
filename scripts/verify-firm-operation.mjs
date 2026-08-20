#!/usr/bin/env node

import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import operation from "../fixtures/synthetic/operation.json" with { type: "json" };
import agreement from "../fixtures/synthetic/documents/professional-services-agreement.json" with { type: "json" };
import statement from "../fixtures/synthetic/documents/statement-of-work.json" with { type: "json" };
import { FirmOperationEngine } from "../runtime/operations/firm-operation-engine.mjs";

const scope = operation.scope;
const workspaceRoot = await mkdtemp(resolve(tmpdir(), "olw-e2e-canary-"));
const engine = new FirmOperationEngine({ workspaceRoot, clock: () => new Date("2031-02-03T12:00:00.000Z") });
const payload = {
  scope,
  firm: { firmId: scope.firmId, displayName: "Example Legal Practice", storageMode: "local" },
  client: { firmId: scope.firmId, clientId: scope.clientId, displayName: "Example Client Company" },
  conflict: operation.conflict,
  engagement: operation.engagement,
  matter: { ...scope, title: "Synthetic Professional Services Matter" },
  original: { bytes: Buffer.from("Synthetic client instructions. No real legal facts."), mediaType: "text/plain", sourceName: "synthetic-instructions.txt", observedAt: "2031-02-03T10:00:00.000Z" },
  intake: { extractedFacts: [{ factId: "fact_demo001", text: "A synthetic package was requested." }], missing: ["Real jurisdiction", "Real party identity"] },
  research: { status: "cannot_assess", question: "Which law applies?", propositions: [], authorities: [], reason: "Synthetic jurisdiction." },
  documents: [agreement, statement],
  consistencyKeys: ["providerName", "clientName", "effectiveDate", "currency", "fixedFee"],
  review: { status: "review-complete", findings: [], limitations: ["No substantive legal approval"] },
  delivery: { channel: "email-draft", recipient: "client@example.invalid", packageName: "Synthetic package" },
  actors: operation.actors
};
const first = await engine.run(payload);
const replay = await engine.run(payload);
process.stdout.write(`${JSON.stringify({ schemaVersion: "1.0", verifier: "complete-supervised-firm-operation", stages: first.state.completedStages, notes: first.state.notes.length, events: first.state.events.length, artifacts: first.state.artifacts.length, rendered: first.state.artifacts.filter((item) => item.format).length, approvals: first.state.approvals.length, receipts: first.receipts.length, externalEffects: first.state.externalEffects, status: first.state.status, replay: { replayed: replay.replayed, receipts: replay.receipts.length, artifacts: replay.state.artifacts.length }, ok: first.state.status === "awaiting-professional-approval" && replay.replayed && first.state.externalEffects === 0 }, null, 2)}\n`);
