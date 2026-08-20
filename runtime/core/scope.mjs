import { assertId } from "./ids.mjs";
import { assertControl } from "./errors.mjs";
import { immutable } from "./canonical-json.mjs";

export const scopeFields = ["firmId", "clientId", "matterId", "runId"];

export function exactScope(value) {
  assertControl(value && typeof value === "object" && !Array.isArray(value), "INVALID_SCOPE", "scope must be an object");
  assertControl(Object.keys(value).length === scopeFields.length && scopeFields.every((field) => Object.hasOwn(value, field)), "INVALID_SCOPE", "scope must contain exactly firmId, clientId, matterId and runId");
  assertId(value.firmId, "frm");
  assertId(value.clientId, "cli");
  assertId(value.matterId, "mat");
  assertId(value.runId, "run");
  return immutable(value);
}

export function sameScope(left, right) {
  return scopeFields.every((field) => left?.[field] === right?.[field]);
}

export function assertSameScope(left, right) {
  assertControl(sameScope(left, right), "SCOPE_MISMATCH", "record does not belong to the exact active scope");
}
