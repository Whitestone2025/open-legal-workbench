import { hashCanonical, immutable } from "./canonical-json.mjs";
import { assertControl } from "./errors.mjs";
import { assertSameScope, exactScope } from "./scope.mjs";

function insert(map, id, record, label) {
  assertControl(!map.has(id), "DUPLICATE_RECORD", `${label} already exists`);
  const frozen = immutable(record);
  map.set(id, frozen);
  return frozen;
}

function required(map, id, label) {
  const record = map.get(id);
  assertControl(record, "RECORD_NOT_FOUND", `${label} was not found`);
  return record;
}

export class InMemoryControlStore {
  #firms = new Map();
  #clients = new Map();
  #matters = new Map();
  #runs = new Map();
  #artifacts = new Map();
  #versions = new Map();
  #approvals = new Map();
  #decisions = new Map();
  #decisionByApproval = new Map();
  #actions = new Map();
  #actionByIdempotency = new Map();
  #receipts = new Map();
  #receiptByIdempotency = new Map();
  #eventsByRun = new Map();
  #eventIds = new Set();

  constructor() {
    Object.seal(this);
  }

  putFirm(record) { return insert(this.#firms, record.firmId, record, "firm"); }
  putClient(record) { return insert(this.#clients, record.clientId, record, "client"); }
  putMatter(record) { return insert(this.#matters, record.matterId, record, "matter"); }
  putRun(record) { return insert(this.#runs, record.runId, record, "run"); }
  putArtifact(record) { return insert(this.#artifacts, record.artifactId, record, "artifact"); }
  putVersion(record) { return insert(this.#versions, record.versionId, record, "artifact version"); }
  putApproval(record) { return insert(this.#approvals, record.approvalId, record, "approval request"); }
  putAction(record) {
    assertControl(!this.#actionByIdempotency.has(record.idempotencyKey), "DUPLICATE_ACTION", "idempotency key already has an external action");
    const action = insert(this.#actions, record.actionId, record, "external action");
    this.#actionByIdempotency.set(record.idempotencyKey, action.actionId);
    return action;
  }

  putDecision(record) {
    assertControl(!this.#decisionByApproval.has(record.approvalId), "APPROVAL_ALREADY_DECIDED", "approval request already has a decision");
    const decision = insert(this.#decisions, record.decisionId, record, "approval decision");
    this.#decisionByApproval.set(record.approvalId, decision.decisionId);
    return decision;
  }

  putReceipt(record) {
    assertControl(!this.#receiptByIdempotency.has(record.idempotencyKey), "DUPLICATE_EFFECT", "idempotency key already has an effect receipt");
    const receipt = insert(this.#receipts, record.receiptId, record, "effect receipt");
    this.#receiptByIdempotency.set(record.idempotencyKey, receipt.receiptId);
    return receipt;
  }

  replaceArtifactCurrentVersion(artifactId, expectedCurrentVersionId, nextVersionId) {
    const current = required(this.#artifacts, artifactId, "artifact");
    assertControl(current.currentVersionId === expectedCurrentVersionId, "CONCURRENT_VERSION_CHANGE", "artifact current version changed");
    const nextVersion = required(this.#versions, nextVersionId, "artifact version");
    assertControl(nextVersion.artifactId === artifactId, "ARTIFACT_VERSION_MISMATCH", "next version does not belong to artifact");
    assertSameScope(current.scope, nextVersion.scope);
    const next = immutable({ ...current, currentVersionId: nextVersionId });
    this.#artifacts.set(artifactId, next);
    return next;
  }

  findFirm(id) { return required(this.#firms, id, "firm"); }
  findClient(id) { return required(this.#clients, id, "client"); }
  findMatter(id) { return required(this.#matters, id, "matter"); }
  findRun(id) { return required(this.#runs, id, "run"); }
  findApproval(id) { return required(this.#approvals, id, "approval request"); }

  findArtifact(scope, id) {
    const record = required(this.#artifacts, id, "artifact");
    assertSameScope(record.scope, exactScope(scope));
    return record;
  }

  findVersion(scope, id) {
    const record = required(this.#versions, id, "artifact version");
    assertSameScope(record.scope, exactScope(scope));
    return record;
  }

  findAction(scope, id) {
    const record = required(this.#actions, id, "external action");
    assertSameScope(record.scope, exactScope(scope));
    return record;
  }

  findActionByIdempotency(idempotencyKey) {
    const actionId = this.#actionByIdempotency.get(idempotencyKey);
    return actionId ? required(this.#actions, actionId, "external action") : null;
  }

  findDecisionForApproval(approvalId) {
    const decisionId = this.#decisionByApproval.get(approvalId);
    return decisionId ? required(this.#decisions, decisionId, "approval decision") : null;
  }

  findReceiptByIdempotency(idempotencyKey) {
    const receiptId = this.#receiptByIdempotency.get(idempotencyKey);
    return receiptId ? required(this.#receipts, receiptId, "effect receipt") : null;
  }

  appendEvent({ eventId, scope, type, actorId, occurredAt, payload }) {
    assertControl(!this.#eventIds.has(eventId), "DUPLICATE_EVENT", "event id already exists");
    const exact = exactScope(scope);
    const events = this.#eventsByRun.get(exact.runId) ?? [];
    if (events.length > 0) assertSameScope(events[0].scope, exact);
    const previousHash = events.length > 0 ? events.at(-1).eventHash : null;
    const base = {
      eventId,
      scope: exact,
      sequence: events.length + 1,
      type,
      actorId,
      occurredAt,
      payload: immutable(payload),
      payloadHash: hashCanonical(payload),
      previousHash
    };
    const event = immutable({ ...base, eventHash: hashCanonical(base) });
    events.push(event);
    this.#eventsByRun.set(exact.runId, events);
    this.#eventIds.add(eventId);
    return event;
  }

  events(scope) {
    const exact = exactScope(scope);
    const events = this.#eventsByRun.get(exact.runId) ?? [];
    if (events.length > 0) assertSameScope(events[0].scope, exact);
    return immutable(events);
  }

  verifyEventChain(scope) {
    const events = this.events(scope);
    let previousHash = null;
    for (let index = 0; index < events.length; index += 1) {
      const event = events[index];
      assertControl(event.sequence === index + 1, "EVENT_CHAIN_INVALID", "event sequence is not contiguous");
      assertControl(event.previousHash === previousHash, "EVENT_CHAIN_INVALID", "event previous hash mismatch");
      const { eventHash, ...base } = event;
      assertControl(hashCanonical(base) === eventHash, "EVENT_CHAIN_INVALID", "event hash mismatch");
      previousHash = eventHash;
    }
    return true;
  }

  counts() {
    return immutable({
      firms: this.#firms.size,
      clients: this.#clients.size,
      matters: this.#matters.size,
      runs: this.#runs.size,
      artifacts: this.#artifacts.size,
      versions: this.#versions.size,
      approvals: this.#approvals.size,
      decisions: this.#decisions.size,
      actions: this.#actions.size,
      receipts: this.#receipts.size,
      events: [...this.#eventsByRun.values()].reduce((sum, events) => sum + events.length, 0)
    });
  }
}
