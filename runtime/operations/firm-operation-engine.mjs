import { createHash } from "node:crypto";
import { access, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { hashCanonical, immutable } from "../core/canonical-json.mjs";
import { assertControl } from "../core/errors.mjs";
import { exactScope } from "../core/scope.mjs";
import { assertPackageConsistency } from "../documents/canonical-document.mjs";
import { renderDocument } from "../documents/document-factory.mjs";
import { appendReceipt, readReceiptLedger } from "../hermes/receipt-ledger.mjs";
import { atomicWriteFile } from "../profile/profile-state.mjs";
import { LocalStorageBackend } from "../storage/local-storage-backend.mjs";

const STAGES = ["firm", "client", "conflict", "engagement", "matter", "ingest", "research", "draft", "review", "render", "delivery-plan"];
const media = { html: "text/html", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", pdf: "application/pdf", manifest: "application/json" };

function digest(bytes) { return createHash("sha256").update(bytes).digest("hex"); }
function id(prefix, value) { return `${prefix}_${hashCanonical(value).slice(0, 16)}`; }
async function exists(path) { try { await access(path); return true; } catch { return false; } }

export class FirmOperationEngine {
  constructor({ workspaceRoot, clock = () => new Date() }) {
    this.workspaceRoot = resolve(workspaceRoot);
    this.clock = clock;
    this.storage = new LocalStorageBackend({ workspaceRoot: this.workspaceRoot, clock });
  }

  #paths(scope) {
    const key = hashCanonical(scope);
    return { state: resolve(this.workspaceRoot, ".olw", "operations", key, "state.json"), receipts: resolve(this.workspaceRoot, ".olw", "operations", key, "receipts.ndjson"), output: resolve(this.workspaceRoot, ".olw", "operations", key, "rendered") };
  }

  async #persist(path, state) { await atomicWriteFile(path, `${JSON.stringify(state, null, 2)}\n`); }

  async #stage({ state, paths, stage, actor, payload, note }) {
    assertControl(STAGES[state.completedStages.length] === stage, "OPERATION_STAGE_ORDER", `expected ${STAGES[state.completedStages.length]}`);
    state = await this.#storeJson(state.scope, state, `transition-${stage}`, payload, actor);
    const event = { sequence: state.events.length + 1, stage, actor, occurredAt: this.clock().toISOString(), payloadHash: hashCanonical(payload) };
    const next = immutable({ ...state, completedStages: [...state.completedStages, stage], notes: [...state.notes, { stage, text: note, actor }], events: [...state.events, event] });
    await appendReceipt(paths.receipts, { kind: "matter.transition", scope: state.scope, stage, actor, payloadHash: event.payloadHash }, { idempotencyKey: hashCanonical({ scope: state.scope, stage, payloadHash: event.payloadHash }) });
    await this.#persist(paths.state, next);
    return next;
  }

  async #storeJson(scope, state, stage, value, actor) {
    const bytes = Buffer.from(`${JSON.stringify(value, null, 2)}\n`);
    const artifactId = id("art", { scope, stage });
    const versionId = id("ver", { scope, stage, value });
    const stored = await this.storage.putArtifactVersion({ scope, artifactId, versionId, bytes, mediaType: "application/json", fileName: `${stage}.json`, controlContentHash: hashCanonical(value), actorId: actor });
    return immutable({ ...state, artifacts: [...state.artifacts, { stage, artifactId, versionId, blobId: stored.blobId, sha256: stored.sha256, mediaType: stored.mediaType }] });
  }

  async status(scopeInput) {
    const scope = exactScope(scopeInput);
    const paths = this.#paths(scope);
    assertControl(await exists(paths.state), "RUN_NOT_FOUND", "operation run does not exist");
    const state = JSON.parse(await readFile(paths.state, "utf8"));
    return immutable({ state, receipts: await readReceiptLedger(paths.receipts), renderDirectory: paths.output });
  }

  async run(input) {
    const scope = exactScope(input.scope);
    const paths = this.#paths(scope);
    const normalized = { ...input, original: { ...input.original, bytes: Buffer.from(input.original.bytes).toString("base64") } };
    const inputHash = hashCanonical(normalized);
    if (await exists(paths.state)) {
      const current = JSON.parse(await readFile(paths.state, "utf8"));
      assertControl(current.inputHash === inputHash, "OPERATION_INPUT_CONFLICT", "run scope already binds different input");
      if (current.status === "awaiting-professional-approval") return immutable({ state: current, receipts: await readReceiptLedger(paths.receipts), renderDirectory: paths.output, replayed: true });
    }
    assertControl(input.firm.firmId === scope.firmId && input.client.firmId === scope.firmId && input.client.clientId === scope.clientId, "OPERATION_SCOPE_MISMATCH", "firm or client scope mismatch");
    assertControl(input.matter.firmId === scope.firmId && input.matter.clientId === scope.clientId && input.matter.matterId === scope.matterId, "OPERATION_SCOPE_MISMATCH", "matter scope mismatch");
    assertControl(input.conflict.outcome === "cleared" && input.conflict.actorType === "qualified-human", "CONFLICT_NOT_CLEARED", "qualified human conflict clearance is required");
    assertControl(input.engagement.outcome === "accepted" && input.engagement.actorType === "qualified-human", "ENGAGEMENT_NOT_ACCEPTED", "qualified human engagement acceptance is required");
    assertControl(input.actors.reviewer !== input.actors.drafter, "INDEPENDENT_REVIEW_REQUIRED", "reviewer must differ from drafter");
    assertControl(input.research.status === "supported" || input.research.status === "cannot_assess", "INVALID_RESEARCH_STATUS", "research must be supported or cannot_assess");

    let state = { schemaVersion: "1.0", scope, inputHash, status: "running", completedStages: [], notes: [], events: [], artifacts: [], approvals: [], externalEffects: 0 };
    await this.storage.initializeMatter(scope);
    state = await this.#stage({ state, paths, stage: "firm", actor: input.actors.operator, payload: input.firm, note: "Firm identity and storage authority recorded." });
    state = await this.#stage({ state, paths, stage: "client", actor: input.actors.operator, payload: input.client, note: "Client record opened within the firm scope." });
    state = { ...state, approvals: [...state.approvals, input.conflict] };
    state = await this.#stage({ state, paths, stage: "conflict", actor: input.conflict.decidedBy, payload: input.conflict, note: "Qualified human cleared the exact conflict record." });
    state = { ...state, approvals: [...state.approvals, input.engagement] };
    state = await this.#stage({ state, paths, stage: "engagement", actor: input.engagement.decidedBy, payload: input.engagement, note: "Qualified human accepted the exact engagement scope." });
    state = await this.#stage({ state, paths, stage: "matter", actor: input.actors.operator, payload: input.matter, note: "Matter and run opened after conflict and engagement gates." });

    const original = await this.storage.putOriginal({ scope, bytes: Buffer.from(input.original.bytes), mediaType: input.original.mediaType, sourceName: input.original.sourceName, observedAt: input.original.observedAt, actorId: input.actors.intake });
    state = await this.#storeJson(scope, state, "intake", { original, extractedFacts: input.intake.extractedFacts, missing: input.intake.missing }, input.actors.intake);
    state = await this.#stage({ state, paths, stage: "ingest", actor: input.actors.intake, payload: { original, intake: input.intake }, note: "Original stored immutably; extraction remains a derived record." });

    state = await this.#storeJson(scope, state, "research", input.research, input.actors.researcher);
    state = await this.#stage({ state, paths, stage: "research", actor: input.actors.researcher, payload: input.research, note: input.research.status === "cannot_assess" ? "No legal proposition asserted; jurisdiction is synthetic." : "Research propositions recorded with sources." });

    const documents = input.documents.map((document) => ({ ...document, scope, status: "review" }));
    assertPackageConsistency(documents, input.consistencyKeys);
    for (const document of documents) state = await this.#storeJson(scope, state, `draft-${document.documentId}`, document, input.actors.drafter);
    state = await this.#stage({ state, paths, stage: "draft", actor: input.actors.drafter, payload: { documentIds: documents.map((item) => item.documentId), consistencyKeys: input.consistencyKeys }, note: "Document package drafted from reviewed structured models." });

    state = await this.#storeJson(scope, state, "review", input.review, input.actors.reviewer);
    state = await this.#stage({ state, paths, stage: "review", actor: input.actors.reviewer, payload: input.review, note: "Independent review completed; no final legal approval inferred." });

    const rendered = [];
    for (const document of documents) {
      const manifest = await renderDocument(document, { outputDirectory: paths.output, basename: document.documentId });
      for (const format of ["html", "docx", "pdf", "manifest"]) {
        const fileName = format === "manifest" ? `${document.documentId}.render.json` : `${document.documentId}.${format}`;
        const bytes = await readFile(resolve(paths.output, fileName));
        const artifactId = id("art", { scope, documentId: document.documentId, format });
        const versionId = id("ver", { scope, documentId: document.documentId, format, sha256: digest(bytes) });
        const stored = await this.storage.putArtifactVersion({ scope, artifactId, versionId, bytes, mediaType: media[format], fileName, controlContentHash: format === "manifest" ? hashCanonical(manifest) : hashCanonical(document), actorId: input.actors.renderer });
        rendered.push({ documentId: document.documentId, format, artifactId, versionId, blobId: stored.blobId, sha256: stored.sha256 });
      }
    }
    state = immutable({ ...state, artifacts: [...state.artifacts, ...rendered] });
    state = await this.#stage({ state, paths, stage: "render", actor: input.actors.renderer, payload: rendered, note: "HTML, DOCX, PDF and manifests rendered and stored with readback hashes." });

    const finalApproval = { approvalId: id("apr", { scope, rendered }), outcome: "pending", actorType: "qualified-human", object: "rendered-package", contentHash: hashCanonical(rendered), requiredBefore: ["legal-advice", "signature", "delivery", "filing"] };
    state = immutable({ ...state, approvals: [...state.approvals, finalApproval] });
    const delivery = { ...input.delivery, status: "prepared", authorizedToSend: false, authorizedToShare: false, approvalId: finalApproval.approvalId, artifactVersions: rendered.filter((item) => item.format === "pdf").map((item) => item.versionId) };
    state = await this.#storeJson(scope, state, "delivery-plan", delivery, input.actors.operator);
    state = await this.#stage({ state, paths, stage: "delivery-plan", actor: input.actors.operator, payload: delivery, note: "Delivery plan prepared only; send and sharing remain unexecuted." });
    state = immutable({ ...state, status: "awaiting-professional-approval" });
    await this.#persist(paths.state, state);
    return immutable({ state, receipts: await readReceiptLedger(paths.receipts), renderDirectory: paths.output, replayed: false });
  }
}
