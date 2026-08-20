import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { appendReceipt } from "../hermes/receipt-ledger.mjs";

export const OBSERVATION_ACTIONS = Object.freeze(["navigate", "read", "open-artifact", "capture"]);
export const EXTERNAL_EFFECT_ACTIONS = Object.freeze(["submit", "send", "sign", "share", "pay", "publish", "upload", "delete"]);

function inside(base, target) {
  const a = resolve(base);
  const b = resolve(target);
  return b === a || b.startsWith(`${a}${sep}`);
}

function safeUrl(raw) {
  const url = new URL(raw);
  assert.equal(url.protocol, "https:", "Browser navigation requires HTTPS");
  assert.equal(Boolean(url.username || url.password), false, "URL credentials are forbidden");
  return { origin: url.origin, path: url.pathname, displayUrl: `${url.origin}${url.pathname}` };
}

export class BrowserPolicy {
  constructor({ profileRoot, scope, sessionId, purpose }) {
    assert.match(sessionId ?? "", /^brs_[a-z0-9_-]{6,128}$/i, "invalid browser sessionId");
    assert.ok(purpose?.trim(), "Browser purpose is required");
    for (const key of ["firmId", "clientId", "matterId", "runId"]) assert.ok(scope?.[key], `${key} is required`);
    this.profileRoot = resolve(profileRoot);
    this.scope = Object.freeze({ firmId: scope.firmId, clientId: scope.clientId, matterId: scope.matterId, runId: scope.runId });
    this.sessionId = sessionId;
    this.purpose = purpose.trim();
    this.sessionRoot = resolve(this.profileRoot, "browser", "sessions", sessionId);
    this.receiptPath = resolve(this.sessionRoot, "receipts.ndjson");
  }

  async initialize() {
    await mkdir(this.sessionRoot, { recursive: true, mode: 0o700 });
    const descriptorPath = resolve(this.sessionRoot, "session.json");
    const desired = { schemaVersion: "1.0", sessionId: this.sessionId, scope: this.scope, purpose: this.purpose, mode: "observe-only" };
    try {
      const existing = JSON.parse(await readFile(descriptorPath, "utf8"));
      assert.deepEqual(existing, desired, "Browser session cannot be rebound to another scope or purpose");
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      await writeFile(descriptorPath, `${JSON.stringify(desired, null, 2)}\n`, { mode: 0o600, flag: "wx" });
    }
    return desired;
  }

  async authorize({ action, target, idempotencyKey }) {
    await this.initialize();
    assert.ok([...OBSERVATION_ACTIONS, ...EXTERNAL_EFFECT_ACTIONS].includes(action), "unknown Browser action");
    let normalizedTarget;
    if (action === "open-artifact") {
      const workspace = resolve(this.profileRoot, "workspace");
      const absolute = resolve(target);
      assert.equal(inside(workspace, absolute), true, "artifact must be inside the isolated workspace");
      normalizedTarget = { artifactPath: absolute.slice(workspace.length + 1).split(sep).join("/") };
    } else {
      normalizedTarget = safeUrl(target);
    }
    const allowed = OBSERVATION_ACTIONS.includes(action);
    const result = await appendReceipt(this.receiptPath, {
      kind: allowed ? "browser-observation-authorized" : "browser-external-effect-stopped",
      sessionId: this.sessionId,
      scope: this.scope,
      purpose: this.purpose,
      action,
      target: normalizedTarget,
      decision: allowed ? "allow" : "stop-before-effect",
      requires: allowed ? [] : ["qualified-human-approval", "controlled-executor", "post-effect-readback"]
    }, { idempotencyKey });
    return { allowed, stoppedBeforeEffect: !allowed, receipt: result.record, replayed: result.replayed };
  }
}
