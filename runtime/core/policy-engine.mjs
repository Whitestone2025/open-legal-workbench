import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { assertControl } from "./errors.mjs";

const repositoryRoot = resolve(fileURLToPath(new URL("../..", import.meta.url)));

export class PolicyEngine {
  constructor(policy) {
    assertControl(policy?.default === "deny", "INVALID_POLICY", "authority policy must deny by default");
    assertControl(Array.isArray(policy.prepareOnly) && Array.isArray(policy.humanOnly) && Array.isArray(policy.controlledExternal), "INVALID_POLICY", "authority classes must be arrays");
    const kinds = [...policy.prepareOnly, ...policy.humanOnly, ...policy.controlledExternal];
    assertControl(new Set(kinds).size === kinds.length, "INVALID_POLICY", "authority classes must not overlap");
    this.policy = policy;
    this.classes = new Map();
    for (const kind of policy.prepareOnly) this.classes.set(kind, "prepare-only");
    for (const kind of policy.humanOnly) this.classes.set(kind, "human-only");
    for (const kind of policy.controlledExternal) this.classes.set(kind, "controlled-external");
  }

  classify(kind) {
    return this.classes.get(kind) ?? "denied";
  }

  assertApprovalRequestAllowed(kind) {
    const classification = this.classify(kind);
    assertControl(classification !== "denied", "ACTION_DENIED", "action kind is denied by default policy");
    assertControl(classification !== "prepare-only", "APPROVAL_NOT_APPLICABLE", "prepare-only work does not authorize an external effect");
    return classification;
  }

  assertSystemExecutionAllowed(kind) {
    const classification = this.classify(kind);
    assertControl(classification !== "denied", "ACTION_DENIED", "action kind is denied by default policy");
    assertControl(classification !== "prepare-only", "PREPARE_ONLY", "prepared work is not an executable external effect");
    assertControl(classification !== "human-only", "HUMAN_ONLY", "this action remains a human responsibility");
    assertControl(classification === "controlled-external", "ACTION_DENIED", "system execution is not allowed");
    return classification;
  }

  assertHumanObservationAllowed(kind) {
    const classification = this.classify(kind);
    assertControl(classification === "human-only", "HUMAN_OBSERVATION_NOT_APPLICABLE", "only a human-only action may be recorded as an observed human effect");
    return classification;
  }
}

export async function loadDefaultPolicy() {
  return new PolicyEngine(JSON.parse(await readFile(resolve(repositoryRoot, "policies/authority.json"), "utf8")));
}
