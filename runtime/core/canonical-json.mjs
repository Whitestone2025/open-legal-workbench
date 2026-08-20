import { createHash } from "node:crypto";
import { assertControl } from "./errors.mjs";

function normalize(value) {
  if (value === null || typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "number") {
    assertControl(Number.isFinite(value), "INVALID_CANONICAL_VALUE", "non-finite number cannot be canonicalized");
    return value;
  }
  if (Array.isArray(value)) return value.map(normalize);
  assertControl(typeof value === "object" && value !== undefined, "INVALID_CANONICAL_VALUE", "unsupported canonical value");
  const prototype = Object.getPrototypeOf(value);
  assertControl(prototype === Object.prototype || prototype === null, "INVALID_CANONICAL_VALUE", "canonical objects must use a plain prototype");
  const output = Object.create(null);
  for (const key of Object.keys(value).sort()) {
    assertControl(value[key] !== undefined, "INVALID_CANONICAL_VALUE", `undefined value at key ${key}`);
    output[key] = normalize(value[key]);
  }
  return output;
}

export function canonicalJson(value) {
  return JSON.stringify(normalize(value));
}

export function hashCanonical(value) {
  return createHash("sha256").update(canonicalJson(value)).digest("hex");
}

export function immutable(value) {
  const clone = JSON.parse(canonicalJson(value));
  const freeze = (item) => {
    if (item && typeof item === "object") {
      for (const child of Object.values(item)) freeze(child);
      Object.freeze(item);
    }
    return item;
  };
  return freeze(clone);
}
