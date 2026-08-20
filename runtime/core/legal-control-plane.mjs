import { hashCanonical, immutable } from "./canonical-json.mjs";
import { ApprovalGateway } from "./approval-gateway.mjs";
import { ContextResolver } from "./context-resolver.mjs";
import { assertControl } from "./errors.mjs";
import { ExecutorBoundary } from "./executor-boundary.mjs";
import { createId, assertId } from "./ids.mjs";
import { InMemoryControlStore } from "./in-memory-control-store.mjs";
import { loadDefaultPolicy } from "./policy-engine.mjs";
import { assertSameScope } from "./scope.mjs";

function requiredText(value, label) {
  assertControl(typeof value === "string" && value.trim().length > 0, "INVALID_FIELD", `${label} is required`);
  return value.trim();
}

export class LegalControlPlane {
  constructor({ store, policyEngine, clock }) {
    this.store = store;
    this.policyEngine = policyEngine;
    this.clock = clock;
    this.context = new ContextResolver(store);
    const appendEvent = (scope, type, actorId, payload) => this.store.appendEvent({ eventId: createId("evt"), scope, type, actorId, occurredAt: this.clock().toISOString(), payload });
    this.approvals = new ApprovalGateway({ store, contextResolver: this.context, policyEngine, clock, appendEvent });
    this.executors = new ExecutorBoundary({ store, contextResolver: this.context, approvalGateway: this.approvals, clock, appendEvent });
    this.appendEvent = appendEvent;
  }

  createFirm({ firmId = createId("frm"), displayName }) {
    assertId(firmId, "frm");
    return this.store.putFirm({ firmId, displayName: requiredText(displayName, "displayName"), createdAt: this.clock().toISOString() });
  }

  createClient({ firmId, clientId = createId("cli"), displayName }) {
    assertId(firmId, "frm");
    assertId(clientId, "cli");
    this.store.findFirm(firmId);
    return this.store.putClient({ clientId, firmId, displayName: requiredText(displayName, "displayName"), createdAt: this.clock().toISOString() });
  }

  createMatter({ firmId, clientId, matterId = createId("mat"), title }) {
    assertId(matterId, "mat");
    this.store.findFirm(firmId);
    const client = this.store.findClient(clientId);
    assertControl(client.firmId === firmId, "SCOPE_RELATION_MISMATCH", "client does not belong to firm");
    return this.store.putMatter({ matterId, firmId, clientId, title: requiredText(title, "title"), createdAt: this.clock().toISOString() });
  }

  createRun({ firmId, clientId, matterId, runId = createId("run"), purpose, actorId }) {
    assertId(runId, "run");
    const matter = this.store.findMatter(matterId);
    assertControl(matter.firmId === firmId && matter.clientId === clientId, "SCOPE_RELATION_MISMATCH", "matter does not belong to exact firm and client");
    const run = this.store.putRun({ runId, firmId, clientId, matterId, purpose: requiredText(purpose, "purpose"), createdAt: this.clock().toISOString() });
    const scope = { firmId, clientId, matterId, runId };
    this.appendEvent(scope, "run.opened", requiredText(actorId, "actorId"), { purpose: run.purpose });
    return run;
  }

  createArtifact({ scope, artifactId = createId("art"), versionId = createId("ver"), kind, content, createdBy }) {
    const context = this.context.resolve(scope);
    assertId(artifactId, "art");
    assertId(versionId, "ver");
    const at = this.clock().toISOString();
    const version = this.store.putVersion({ versionId, artifactId, scope: context.scope, versionNumber: 1, contentHash: hashCanonical(content), material: true, createdAt: at, createdBy: requiredText(createdBy, "createdBy") });
    const artifact = this.store.putArtifact({ artifactId, scope: context.scope, kind: requiredText(kind, "kind"), currentVersionId: version.versionId, createdAt: at });
    this.appendEvent(context.scope, "artifact.created", createdBy, { artifactId, versionId, kind: artifact.kind, contentHash: version.contentHash });
    return Object.freeze({ artifact, version, changed: true });
  }

  addArtifactVersion({ scope, artifactId, versionId = createId("ver"), content, createdBy }) {
    const context = this.context.resolve(scope);
    const artifact = this.store.findArtifact(context.scope, artifactId);
    const current = this.store.findVersion(context.scope, artifact.currentVersionId);
    const contentHash = hashCanonical(content);
    if (contentHash === current.contentHash) return Object.freeze({ artifact, version: current, changed: false });
    assertId(versionId, "ver");
    const version = this.store.putVersion({
      versionId,
      artifactId,
      scope: context.scope,
      versionNumber: current.versionNumber + 1,
      contentHash,
      material: true,
      createdAt: this.clock().toISOString(),
      createdBy: requiredText(createdBy, "createdBy")
    });
    const updatedArtifact = this.store.replaceArtifactCurrentVersion(artifactId, current.versionId, version.versionId);
    this.appendEvent(context.scope, "artifact.version-created", createdBy, { artifactId, previousVersionId: current.versionId, versionId: version.versionId, contentHash, approvalReset: true });
    return Object.freeze({ artifact: updatedArtifact, version, changed: true });
  }

  createExternalAction({ scope, approvalId, requestedBy }) {
    const context = this.context.resolve(scope);
    const request = this.store.findApproval(approvalId);
    assertSameScope(request.scope, context.scope);
    const decision = this.store.findDecisionForApproval(approvalId);
    assertControl(decision?.outcome === "approved", "APPROVAL_NOT_APPROVED", "approved decision required before creating an external action");
    const actionBase = {
      scope: context.scope,
      objectId: request.objectId,
      versionId: request.versionId,
      kind: request.actionKind,
      destination: immutable(request.destination),
      contentHash: request.contentHash,
      approvalId: request.approvalId,
      requestedBy: requiredText(requestedBy, "requestedBy")
    };
    const idempotencyKey = hashCanonical({ approvalId: request.approvalId, requestHash: request.requestHash });
    const existing = this.store.findActionByIdempotency(idempotencyKey);
    if (existing) return existing;
    const action = this.store.putAction({
      actionId: createId("act"),
      ...actionBase,
      idempotencyKey
    });
    this.appendEvent(context.scope, "external-action.prepared", requestedBy, { actionId: action.actionId, approvalId, kind: action.kind, idempotencyKey: action.idempotencyKey });
    return action;
  }
}

export async function createLegalControlPlane({ clock = () => new Date(), store = new InMemoryControlStore(), policyEngine } = {}) {
  return new LegalControlPlane({ store, policyEngine: policyEngine ?? await loadDefaultPolicy(), clock });
}
