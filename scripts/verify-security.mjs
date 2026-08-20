#!/usr/bin/env node
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { buildSbom } from "../runtime/security/sbom.mjs";
import { assertPinnedRelease } from "../runtime/connectors/gogcli-toolchain.mjs";
import release from "../integrations/google-workspace/gogcli-release.json" with { type: "json" };
import nemoSource from "../integrations/nemoclaw/nemoclaw-source.json" with { type: "json" };
import nemoContract from "../contracts/security/nemoclaw-runtime.json" with { type: "json" };
import { inspectNemoClawRuntime, validateNemoClawSource } from "../runtime/security/nemoclaw-runtime.mjs";

const root = resolve(import.meta.dirname, "..");
const pkg = JSON.parse(await readFile(resolve(root, "package.json"), "utf8"));
for (const field of ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"]) assert.equal(Object.keys(pkg[field] ?? {}).length, 0, `${field} must remain empty in the release baseline`);
assertPinnedRelease(release);
validateNemoClawSource(nemoSource);
assert.equal(nemoContract.credentialRules.googleOauthInSandbox, false);
assert.equal(nemoContract.credentialRules.googleKeyringInSandbox, false);
assert.deepEqual(JSON.parse(await readFile(resolve(root, "sbom.cdx.json"), "utf8")), buildSbom(), "SBOM is stale");
const config = await readFile(resolve(root, "config.yaml"), "utf8");
assert.match(config, /^\s*cua_telemetry:\s*false$/m);
assert.doesNotMatch(config, /telemetry_endpoint|analytics_endpoint|sentry_dsn/i);

const forbidden = [];
for (const directory of ["roles", "skills", "workflows"]) {
  const walk = async (path) => {
    for (const entry of await readdir(path, { withFileTypes: true })) {
      const absolute = resolve(path, entry.name);
      if (entry.isDirectory()) await walk(absolute);
      else {
        const text = await readFile(absolute, "utf8");
        if (/runtime\/connectors|GoogleWorkspaceConnector|\bgog\s+(?:gmail|drive|docs|sheets|calendar|chat|meet)|mcp__[^\s]+/i.test(text)) forbidden.push(absolute.slice(root.length + 1));
      }
    }
  };
  await walk(resolve(root, directory));
}
assert.deepEqual(forbidden, [], "roles, skills and workflows must not access connectors directly");
const baseline = JSON.parse(await readFile(resolve(root, "contracts/security/security-baseline.json"), "utf8"));
assert.equal(baseline.telemetry.sensitivePayloads, false);
assert.equal(baseline.connectorAuthority.roles, "none");
assert.equal(baseline.connectorAuthority.skills, "none");
for (const file of ["docs/security/THREAT-MODEL.md", "docs/security/NEMOCLAW-HARDENING.md", "docs/security/INCIDENT-RESPONSE.md", "schemas/security/pack-signature.schema.json"]) await readFile(resolve(root, file));
const nemoDoctor = await inspectNemoClawRuntime({ mode: "nemoclaw", envPath: "", platform: process.platform });
assert.equal(nemoDoctor.status, "not-installed");
assert.equal(nemoDoctor.productionReady, false);
process.stdout.write(`${JSON.stringify({ schemaVersion: "1.0", verifier: "security-baseline", npmDependencies: 0, sbomComponents: buildSbom().components.length, gogcliAssetsPinned: Object.keys(release.releaseAssets).length, nemoClaw: { version: nemoSource.version, commit: nemoSource.commit, maturity: nemoSource.maturity, automaticInstall: nemoSource.automaticInstall, localDoctor: nemoDoctor.status }, sensitiveTelemetry: false, directConnectorAccessFindings: 0, threatActors: baseline.threatActors.length, mandatoryControls: baseline.mandatoryControls.length, ok: true }, null, 2)}\n`);
