import { access, readFile } from "node:fs/promises";
import { delimiter, isAbsolute, resolve } from "node:path";
import { assertControl } from "../core/errors.mjs";
import source from "../../integrations/nemoclaw/nemoclaw-source.json" with { type: "json" };
import contract from "../../contracts/security/nemoclaw-runtime.json" with { type: "json" };

export const NEMOCLAW_COMMIT = "ee7a17696033749cb1e6d201367b6ce69ba0e271";

export function validateNemoClawSource(candidate = source) {
  assertControl(candidate.repository === "https://github.com/NVIDIA/NemoClaw", "NEMOCLAW_SOURCE_INVALID", "NemoClaw repository must be the official NVIDIA repository");
  assertControl(candidate.license === "Apache-2.0", "NEMOCLAW_LICENSE_INVALID", "NemoClaw license must be Apache-2.0");
  assertControl(candidate.commit === NEMOCLAW_COMMIT && candidate.commitSignatureVerified === true, "NEMOCLAW_PIN_INVALID", "NemoClaw must use the reviewed signed commit");
  assertControl(candidate.maturity === "alpha" && candidate.releaseArtifactAvailable === false, "NEMOCLAW_MATURITY_INVALID", "NemoClaw alpha/no-release status must remain explicit");
  assertControl(candidate.relationship === "optional-external-not-vendored" && candidate.automaticInstall === false, "NEMOCLAW_INSTALL_POLICY_INVALID", "NemoClaw must remain optional, external and never auto-installed");
  return true;
}

export function evaluateNemoClawRuntime({ mode = "nemoclaw", platform = process.platform, installed = {}, attestation = {} } = {}) {
  validateNemoClawSource();
  if (mode === "native") return { schemaVersion: "1.0", mode: "native", status: "ready", assurance: "native-isolated-lower-assurance", productionReady: true, blockingControls: [], ok: true };
  assertControl(mode === "nemoclaw", "SECURITY_MODE_INVALID", "security mode must be native or nemoclaw");
  const requiredBinaries = ["nemoclaw", "openshell"];
  const missingBinaries = requiredBinaries.filter((name) => installed[name] !== true);
  if (missingBinaries.length) return { schemaVersion: "1.0", mode, status: "not-installed", assurance: "unavailable", productionReady: false, missingBinaries, blockingControls: ["pinned-runtime-not-installed"], ok: false };
  assertControl(attestation.sourceCommit === NEMOCLAW_COMMIT, "NEMOCLAW_ATTESTATION_PIN_MISMATCH", "runtime attestation must identify the reviewed NemoClaw commit");
  const platformName = platform === "linux" ? "linux" : platform === "darwin" ? "darwin" : "unsupported";
  if (platformName === "unsupported") return { schemaVersion: "1.0", mode, status: "unsupported", assurance: "unavailable", productionReady: false, platform, blockingControls: ["supported-platform"], ok: false };
  const required = [...contract.mandatoryControls, ...contract.platformControls[platformName]];
  const blockingControls = required.filter((name) => attestation.controls?.[name] !== true);
  const prohibitedMounts = new Set(attestation.mounts ?? []);
  for (const mount of contract.prohibitedMounts) if (prohibitedMounts.has(mount)) blockingControls.push(`prohibited-mount:${mount}`);
  if (attestation.rawCredentialMaterial === true) blockingControls.push("raw-credential-material");
  const uniqueBlocks = [...new Set(blockingControls)].sort();
  const ready = uniqueBlocks.length === 0;
  return { schemaVersion: "1.0", mode, status: ready ? "ready" : "degraded", assurance: ready ? "reinforced" : "insufficient", productionReady: ready, platform: platformName, sourceCommit: attestation.sourceCommit, blockingControls: uniqueBlocks, ok: ready };
}

async function executableOnPath(name, envPath = process.env.PATH ?? "") {
  for (const directory of envPath.split(delimiter).filter(Boolean)) {
    const candidate = resolve(directory, name);
    try {
      await access(candidate);
      return true;
    } catch {}
  }
  return false;
}

export async function inspectNemoClawRuntime({ mode = "nemoclaw", attestationPath, envPath, platform = process.platform } = {}) {
  if (mode === "native") return evaluateNemoClawRuntime({ mode });
  const installed = { nemoclaw: await executableOnPath("nemoclaw", envPath), openshell: await executableOnPath("openshell", envPath) };
  if (!installed.nemoclaw || !installed.openshell) return evaluateNemoClawRuntime({ mode, platform, installed });
  assertControl(attestationPath && isAbsolute(attestationPath), "NEMOCLAW_ATTESTATION_REQUIRED", "an absolute attestation file is required before reinforced mode can be declared ready");
  const attestation = JSON.parse(await readFile(attestationPath, "utf8"));
  return evaluateNemoClawRuntime({ mode, platform, installed, attestation });
}
