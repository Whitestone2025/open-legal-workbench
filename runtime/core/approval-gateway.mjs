import { hashCanonical, immutable } from "./canonical-json.mjs";
import { assertControl } from "./errors.mjs";
import { createId } from "./ids.mjs";
import { assertSameScope, exactScope } from "./scope.mjs";

function approvalBinding(request) {
  return {
    scope: request.scope,
    objectType: request.objectType,
    objectId: request.objectId,
    versionId: request.versionId,
    actionKind: request.actionKind,
    destination: request.destination,
    contentHash: request.contentHash,
    expiresAt: request.expiresAt
  };
}

function validDestination(value) {
  return value && typeof value === "object" && !Array.isArray(value) && Object.keys(value).length > 0;
}

export class ApprovalGateway {
  constructor({ store, contextResolver, policyEngine, clock, appendEvent }) {
    this.store = store;
    this.contextResolver = contextResolver;
    this.policyEngine = policyEngine;
    this.clock = clock;
    this.appendEvent = appendEvent;
  }

  request({ scope: scopeInput, artifactId, versionId, actionKind, destination, preparedBy, requestedBy, expiresAt }) {
    const { scope } = this.contextResolver.resolve(scopeInput);
    this.policyEngine.assertApprovalRequestAllowed(actionKind);
    assertControl(validDestination(destination), "INVALID_DESTINATION", "approval destination must be a non-empty object");
    assertControl(typeof preparedBy === "string" && preparedBy.length > 0, "INVALID_ACTOR", "preparedBy is required");
    assertControl(typeof requestedBy === "string" && requestedBy.length > 0, "INVALID_ACTOR", "requestedBy is required");
    const artifact = this.store.findArtifact(scope, artifactId);
    const version = this.store.findVersion(scope, versionId);
    assertControl(version.artifactId === artifact.artifactId, "ARTIFACT_VERSION_MISMATCH", "version does not belong to artifact");
    assertControl(artifact.currentVersionId === version.versionId, "STALE_VERSION", "approval must bind the current artifact version");
    const createdAt = this.clock().toISOString();
    const expiry = new Date(expiresAt);
    assertControl(Number.isFinite(expiry.getTime()) && expiry.getTime() > new Date(createdAt).getTime(), "INVALID_EXPIRY", "approval expiry must be in the future");
    const base = {
      approvalId: createId("apr"),
      scope,
      objectType: "artifact",
      objectId: artifact.artifactId,
      versionId: version.versionId,
      actionKind,
      destination: immutable(destination),
      contentHash: version.contentHash,
      preparedBy,
      requestedBy,
      createdAt,
      expiresAt: expiry.toISOString()
    };
    const request = this.store.putApproval({ ...base, requestHash: hashCanonical(approvalBinding(base)) });
    this.appendEvent(scope, "approval.requested", requestedBy, { approvalId: request.approvalId, objectId: request.objectId, versionId: request.versionId, actionKind: request.actionKind, requestHash: request.requestHash });
    return request;
  }

  decide({ scope: scopeInput, approvalId, outcome, decidedBy }) {
    const { scope } = this.contextResolver.resolve(scopeInput);
    const request = this.store.findApproval(approvalId);
    assertSameScope(request.scope, scope);
    assertControl(outcome === "approved" || outcome === "rejected", "INVALID_DECISION", "approval outcome must be approved or rejected");
    assertControl(typeof decidedBy === "string" && decidedBy.length > 0, "INVALID_ACTOR", "decidedBy is required");
    assertControl(decidedBy !== request.preparedBy && decidedBy !== request.requestedBy, "SELF_APPROVAL_FORBIDDEN", "preparer or requester cannot decide their own approval request");
    assertControl(new Date(request.expiresAt).getTime() > this.clock().getTime(), "APPROVAL_EXPIRED", "expired approval request cannot be decided");
    const decision = this.store.putDecision({
      decisionId: createId("dec"),
      approvalId: request.approvalId,
      scope,
      outcome,
      decidedBy,
      decidedAt: this.clock().toISOString(),
      requestHash: request.requestHash
    });
    this.appendEvent(scope, `approval.${outcome}`, decidedBy, { approvalId: request.approvalId, decisionId: decision.decisionId, requestHash: request.requestHash });
    return decision;
  }

  validateAction(action, { mode = "system" } = {}) {
    const { scope } = this.contextResolver.resolve(action.scope);
    if (mode === "system") this.policyEngine.assertSystemExecutionAllowed(action.kind);
    else if (mode === "human-observed") this.policyEngine.assertHumanObservationAllowed(action.kind);
    else assertControl(false, "INVALID_EXECUTION_MODE", "unknown approval validation mode");
    const request = this.store.findApproval(action.approvalId);
    assertSameScope(request.scope, scope);
    const decision = this.store.findDecisionForApproval(request.approvalId);
    assertControl(decision?.outcome === "approved", "APPROVAL_NOT_APPROVED", "action requires an approved decision");
    assertControl(decision.requestHash === request.requestHash, "APPROVAL_INTEGRITY_FAILURE", "approval decision does not bind request hash");
    assertControl(hashCanonical(approvalBinding(request)) === request.requestHash, "APPROVAL_INTEGRITY_FAILURE", "approval request binding changed");
    assertControl(new Date(request.expiresAt).getTime() > this.clock().getTime(), "APPROVAL_EXPIRED", "approval expired before execution");
    assertControl(request.objectId === action.objectId && request.versionId === action.versionId, "APPROVAL_BINDING_MISMATCH", "action object or version differs from approval");
    assertControl(request.actionKind === action.kind, "APPROVAL_BINDING_MISMATCH", "action kind differs from approval");
    assertControl(hashCanonical(request.destination) === hashCanonical(action.destination), "APPROVAL_BINDING_MISMATCH", "action destination differs from approval");
    assertControl(request.contentHash === action.contentHash, "APPROVAL_BINDING_MISMATCH", "action content differs from approval");
    assertControl(action.idempotencyKey === hashCanonical({ approvalId: request.approvalId, requestHash: request.requestHash }), "IDEMPOTENCY_BINDING_MISMATCH", "action idempotency key does not match approval binding");
    const artifact = this.store.findArtifact(scope, request.objectId);
    const version = this.store.findVersion(scope, request.versionId);
    assertControl(artifact.currentVersionId === request.versionId, "STALE_APPROVAL", "material change invalidated approval");
    assertControl(version.contentHash === request.contentHash, "STALE_APPROVAL", "approved content hash is no longer current");
    return Object.freeze({ request, decision, artifact, version });
  }
}
