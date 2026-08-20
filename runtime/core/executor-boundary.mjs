import { hashCanonical } from "./canonical-json.mjs";
import { assertControl } from "./errors.mjs";
import { createId } from "./ids.mjs";

export class ExecutorBoundary {
  constructor({ store, contextResolver, approvalGateway, clock, appendEvent }) {
    this.store = store;
    this.contextResolver = contextResolver;
    this.approvalGateway = approvalGateway;
    this.clock = clock;
    this.appendEvent = appendEvent;
    this.executors = new Map();
    this.inFlight = new Map();
  }

  register({ executorId, kinds, supportsIdempotency, execute, readback }) {
    assertControl(typeof executorId === "string" && executorId.length > 0, "INVALID_EXECUTOR", "executor id is required");
    assertControl(!this.executors.has(executorId), "DUPLICATE_EXECUTOR", "executor is already registered");
    assertControl(Array.isArray(kinds) && kinds.length > 0, "INVALID_EXECUTOR", "executor must declare action kinds");
    assertControl(supportsIdempotency === true, "EXECUTOR_NOT_IDEMPOTENT", "external executor must support idempotency keys");
    assertControl(typeof execute === "function" && typeof readback === "function", "INVALID_EXECUTOR", "executor and readback functions are required");
    this.executors.set(executorId, Object.freeze({ executorId, kinds: Object.freeze([...new Set(kinds)]), execute, readback }));
  }

  async execute(action, { executorId, actorId }) {
    this.contextResolver.resolve(action.scope);
    const storedAction = this.store.findAction(action.scope, action.actionId);
    assertControl(hashCanonical(storedAction) === hashCanonical(action), "ACTION_INTEGRITY_FAILURE", "external action differs from stored record");
    const existing = this.store.findReceiptByIdempotency(action.idempotencyKey);
    if (existing) {
      assertControl(existing.actionId === action.actionId, "RECEIPT_BINDING_MISMATCH", "effect receipt belongs to another action");
      return { receipt: existing, replayed: true };
    }
    if (this.inFlight.has(action.idempotencyKey)) {
      const receipt = await this.inFlight.get(action.idempotencyKey);
      return { receipt, replayed: true };
    }
    const operation = this.#executeOnce(action, { executorId, actorId });
    this.inFlight.set(action.idempotencyKey, operation);
    try {
      return { receipt: await operation, replayed: false };
    } finally {
      this.inFlight.delete(action.idempotencyKey);
    }
  }

  async recordObservedHumanEffect(action, { observedBy, externalReference, readback }) {
    this.contextResolver.resolve(action.scope);
    const storedAction = this.store.findAction(action.scope, action.actionId);
    assertControl(hashCanonical(storedAction) === hashCanonical(action), "ACTION_INTEGRITY_FAILURE", "external action differs from stored record");
    const existing = this.store.findReceiptByIdempotency(action.idempotencyKey);
    if (existing) {
      assertControl(existing.actionId === action.actionId, "RECEIPT_BINDING_MISMATCH", "effect receipt belongs to another action");
      return { receipt: existing, replayed: true };
    }
    if (this.inFlight.has(action.idempotencyKey)) {
      const receipt = await this.inFlight.get(action.idempotencyKey);
      return { receipt, replayed: true };
    }
    const operation = this.#recordObservedOnce(action, { observedBy, externalReference, readback });
    this.inFlight.set(action.idempotencyKey, operation);
    try {
      return { receipt: await operation, replayed: false };
    } finally {
      this.inFlight.delete(action.idempotencyKey);
    }
  }

  async #executeOnce(action, { executorId, actorId }) {
    const validated = this.approvalGateway.validateAction(action);
    const executor = this.executors.get(executorId);
    assertControl(executor, "EXECUTOR_NOT_REGISTERED", "requested executor is not registered");
    assertControl(executor.kinds.includes(action.kind), "EXECUTOR_CAPABILITY_DENIED", "executor is not registered for action kind");
    assertControl(typeof actorId === "string" && actorId.length > 0, "INVALID_ACTOR", "executor actor is required");
    assertControl(actorId !== validated.request.preparedBy && actorId !== validated.request.requestedBy && actorId !== validated.decision.decidedBy, "EXECUTOR_SEPARATION_REQUIRED", "executor actor must be separate from preparer, requester and approver");
    const effect = await executor.execute({ action, idempotencyKey: action.idempotencyKey });
    assertControl(effect && typeof effect.externalReference === "string" && effect.externalReference.length > 0, "EXECUTION_UNVERIFIED", "executor did not return an external reference");
    const readback = await executor.readback({ action, effect, idempotencyKey: action.idempotencyKey });
    assertControl(readback?.verified === true, "READBACK_FAILED", "external effect readback was not verified");
    const receipt = this.store.putReceipt({
      receiptId: createId("rcp"),
      actionId: action.actionId,
      scope: action.scope,
      idempotencyKey: action.idempotencyKey,
      executorId,
      performedAt: this.clock().toISOString(),
      externalReferenceHash: hashCanonical(effect.externalReference),
      readbackHash: hashCanonical(readback),
      verified: true
    });
    this.appendEvent(action.scope, "external-effect.verified", actorId, { actionId: action.actionId, receiptId: receipt.receiptId, executorId, idempotencyKey: action.idempotencyKey });
    return receipt;
  }

  async #recordObservedOnce(action, { observedBy, externalReference, readback }) {
    const validated = this.approvalGateway.validateAction(action, { mode: "human-observed" });
    assertControl(typeof observedBy === "string" && observedBy.length > 0, "INVALID_ACTOR", "human observer is required");
    assertControl(observedBy !== validated.request.preparedBy && observedBy !== validated.request.requestedBy && observedBy !== validated.decision.decidedBy, "EXECUTOR_SEPARATION_REQUIRED", "human observer must be separate from preparer, requester and approver");
    assertControl(typeof externalReference === "string" && externalReference.length > 0, "EXECUTION_UNVERIFIED", "observed human effect requires an external reference");
    assertControl(readback?.verified === true, "READBACK_FAILED", "observed human effect requires verified readback");
    const receipt = this.store.putReceipt({
      receiptId: createId("rcp"),
      actionId: action.actionId,
      scope: action.scope,
      idempotencyKey: action.idempotencyKey,
      executorId: `human-observed:${observedBy}`,
      performedAt: this.clock().toISOString(),
      externalReferenceHash: hashCanonical(externalReference),
      readbackHash: hashCanonical(readback),
      verified: true
    });
    this.appendEvent(action.scope, "human-effect.observed", observedBy, { actionId: action.actionId, receiptId: receipt.receiptId, idempotencyKey: action.idempotencyKey });
    return receipt;
  }
}
