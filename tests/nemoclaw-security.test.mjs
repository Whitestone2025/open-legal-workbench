import assert from "node:assert/strict";
import test from "node:test";
import contract from "../contracts/security/nemoclaw-runtime.json" with { type: "json" };
import source from "../integrations/nemoclaw/nemoclaw-source.json" with { type: "json" };
import { NEMOCLAW_COMMIT, evaluateNemoClawRuntime, inspectNemoClawRuntime, validateNemoClawSource } from "../runtime/security/nemoclaw-runtime.mjs";

function attestation(platform) {
  const names = [...contract.mandatoryControls, ...contract.platformControls[platform]];
  return { sourceCommit: NEMOCLAW_COMMIT, controls: Object.fromEntries(names.map((name) => [name, true])), mounts: ["exact-lawyer-workspace"], rawCredentialMaterial: false };
}

test("NemoClaw is optional, non-vendored, alpha and pinned to the reviewed signed commit", () => {
  assert.equal(validateNemoClawSource(source), true);
  assert.equal(source.automaticInstall, false);
  assert.equal(source.releaseArtifactAvailable, false);
});

test("reinforced mode fails closed when external binaries are not installed", async () => {
  const result = await inspectNemoClawRuntime({ mode: "nemoclaw", envPath: "", platform: "darwin" });
  assert.equal(result.status, "not-installed");
  assert.equal(result.productionReady, false);
});

test("reinforced mode requires every common and platform security control", () => {
  const result = evaluateNemoClawRuntime({ mode: "nemoclaw", platform: "linux", installed: { nemoclaw: true, openshell: true }, attestation: attestation("linux") });
  assert.equal(result.status, "ready");
  assert.equal(result.productionReady, true);
  const degraded = attestation("linux");
  degraded.controls.landlockEnforced = false;
  degraded.controls.capabilityDropRequired = false;
  assert.deepEqual(evaluateNemoClawRuntime({ mode: "nemoclaw", platform: "linux", installed: { nemoclaw: true, openshell: true }, attestation: degraded }).blockingControls, ["capabilityDropRequired", "landlockEnforced"]);
});

test("dangerous mounts and raw credentials block reinforced mode", () => {
  const candidate = attestation("darwin");
  candidate.mounts.push("host-home", "docker-socket", "google-keyring");
  candidate.rawCredentialMaterial = true;
  const result = evaluateNemoClawRuntime({ mode: "nemoclaw", platform: "darwin", installed: { nemoclaw: true, openshell: true }, attestation: candidate });
  assert.equal(result.status, "degraded");
  assert.deepEqual(result.blockingControls, ["prohibited-mount:docker-socket", "prohibited-mount:google-keyring", "prohibited-mount:host-home", "raw-credential-material"]);
});

test("Google OAuth and connector execution remain on the host boundary", () => {
  assert.equal(contract.credentialRules.googleOauthInSandbox, false);
  assert.equal(contract.credentialRules.googleKeyringInSandbox, false);
  assert.ok(contract.boundaries.hostControlPlane.includes("google-oauth"));
  assert.ok(contract.mandatoryControls.includes("googleExecutorHostOnly"));
});

test("native mode remains available and is labelled lower assurance", () => {
  const result = evaluateNemoClawRuntime({ mode: "native" });
  assert.equal(result.status, "ready");
  assert.equal(result.assurance, "native-isolated-lower-assurance");
});
