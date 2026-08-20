import { randomUUID } from "node:crypto";
import { assertControl } from "./errors.mjs";

const prefixes = new Set(["frm", "cli", "mat", "run", "art", "ver", "apr", "dec", "act", "rcp", "evt"]);

export function createId(prefix) {
  assertControl(prefixes.has(prefix), "INVALID_ID_PREFIX", "unknown record id prefix");
  return `${prefix}_${randomUUID().replaceAll("-", "")}`;
}

export function assertId(value, prefix) {
  assertControl(typeof value === "string" && new RegExp(`^${prefix}_[a-z0-9]{6,64}$`).test(value), "INVALID_ID", `invalid ${prefix} identifier`);
  return value;
}
