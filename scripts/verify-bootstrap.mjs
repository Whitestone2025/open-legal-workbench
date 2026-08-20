#!/usr/bin/env node

import assert from "node:assert/strict";
import { access, lstat, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));

const requiredFiles = [
  ".github/workflows/ci.yml",
  ".gitignore",
  ".env.template",
  ".hermes.md",
  "AGENTS.md",
  "CODE_OF_CONDUCT.md",
  "CONTRIBUTING.md",
  "contracts/approvals/approval-binding.json",
  "contracts/capabilities/loading.json",
  "contracts/domain/entities.json",
  "contracts/execution/control-plane.json",
  "contracts/packs/trust-pipeline.json",
  "contracts/documents/factory.json",
  "contracts/storage/backend.json",
  "contracts/hermes/runtime.json",
  "contracts/connectors/google-workspace.json",
  "contracts/operations/end-to-end.json",
  "contracts/operations/lawyer-surface.json",
  "contracts/security/security-baseline.json",
  "DCO.md",
  "DISCLAIMER.md",
  "LICENSE",
  "NOTICE",
  "README.md",
  "README.es.md",
  "SECURITY.md",
  "SOUL.md",
  "TODOS.md",
  "docs/decisions/ADR-0001-clean-room.md",
  "docs/decisions/ADR-0002-profile-state-ownership.md",
  "docs/decisions/ADR-0004-local-storage-ledger.md",
  "docs/architecture/LOCAL-STORAGE.md",
  "docs/architecture/GOOGLE-WORKSPACE.md",
  "docs/architecture/FIRM-OPERATION.md",
  "docs/security/THREAT-MODEL.md",
  "docs/security/INCIDENT-RESPONSE.md",
  "docs/compliance/LICENSE-CLEARANCE.md",
  "docs/manuals/LAWYER-MANUAL.md",
  "docs/manuals/MAINTAINER-GUIDE.md",
  "docs/manuals/PACK-AUTHORING.md",
  "docs/manuals/TROUBLESHOOTING.md",
  "docs/demo/SYNTHETIC-CASE.md",
  "docs/architecture/PACKS.md",
  "docs/architecture/CAPABILITY-SYSTEM.md",
  "docs/architecture/DOCUMENT-FACTORY.md",
  "docs/spec/CAPABILITY-SPEC.json",
  "fixtures/synthetic/client.json",
  "fixtures/synthetic/firm.json",
  "fixtures/synthetic/matter.json",
  "fixtures/synthetic/scenario.json",
  "fixtures/synthetic/documents/golden.json",
  "packs/synthetic-example/manifest.json",
  "policies/authority.json",
  "policies/publication-denylist.json",
  "provenance/BUILD-ORIGIN.md",
  "provenance/RELEASE-PROCESS.md",
  "provenance/release-signers",
  "runtime/profile/distribution-files.json",
  "runtime/profile/state-ownership.json",
  "runtime/core/approval-gateway.mjs",
  "runtime/core/canonical-json.mjs",
  "runtime/core/context-resolver.mjs",
  "runtime/core/errors.mjs",
  "runtime/core/executor-boundary.mjs",
  "runtime/core/ids.mjs",
  "runtime/core/in-memory-control-store.mjs",
  "runtime/core/legal-control-plane.mjs",
  "runtime/core/policy-engine.mjs",
  "runtime/core/scope.mjs",
  "runtime/storage/local-storage-backend.mjs",
  "runtime/packs/pack-manager.mjs",
  "runtime/hermes/model-slots.mjs",
  "runtime/hermes/receipt-ledger.mjs",
  "runtime/hermes/desktop-profile.mjs",
  "runtime/browser/browser-policy.mjs",
  "runtime/connectors/gogcli-toolchain.mjs",
  "runtime/connectors/gogcli-installer.mjs",
  "runtime/connectors/google-root-bootstrap.mjs",
  "runtime/connectors/google-workspace-policy.mjs",
  "runtime/operations/firm-operation-engine.mjs",
  "runtime/operations/lawyer-workspace.mjs",
  "runtime/security/pack-signature.mjs",
  "runtime/security/sbom.mjs",
  "schemas/control/approvals.schema.json",
  "schemas/control/effects-events.schema.json",
  "schemas/capabilities/role.schema.json",
  "schemas/capabilities/workflow.schema.json",
  "schemas/domain/artifacts.schema.json",
  "schemas/domain/scope.schema.json",
  "schemas/storage/index.schema.json",
  "schemas/storage/ledger.schema.json",
  "schemas/storage/migration-manifest.schema.json",
  "schemas/packs/manifest.schema.json",
  "schemas/packs/receipt.schema.json",
  "schemas/documents/canonical-document.schema.json",
  "schemas/documents/render-manifest.schema.json",
  "schemas/hermes/model-slots.schema.json",
  "schemas/hermes/browser-session.schema.json",
  "schemas/connectors/google-workspace.schema.json",
  "schemas/operations/run-state.schema.json",
  "schemas/operations/lawyer-workspace.schema.json",
  "schemas/security/pack-signature.schema.json",
  "scripts/olw",
  "scripts/olw.cmd",
  "scripts/olw.mjs",
  "scripts/olw-render.mjs",
  "scripts/olw-hermes",
  "scripts/olw-hermes.cmd",
  "scripts/olw-launch.mjs",
  "scripts/olw-profile.mjs",
  "scripts/olw-desktop.mjs",
  "scripts/verify-hermes-runtime.mjs",
  "scripts/verify-google-workspace.mjs",
  "scripts/verify-firm-operation.mjs",
  "scripts/generate-sbom.mjs",
  "scripts/verify-security.mjs",
  "scripts/verify-documentation.mjs",
  "scripts/demo-synthetic-case.mjs",
  "scripts/build-release.mjs",
  "scripts/verify-release.mjs",
  "sbom.cdx.json",
  "scripts/scan-publication.mjs"
];

for (const relativePath of requiredFiles) {
  await access(resolve(root, relativePath));
  assert.equal((await lstat(resolve(root, relativePath))).isFile(), true, `${relativePath} must be a file`);
}

const packageJson = JSON.parse(await readFile(resolve(root, "package.json"), "utf8"));
assert.equal(packageJson.name, "open-legal-workbench");
assert.equal(packageJson.version, "0.1.0-rc.5");
assert.equal(packageJson.private, false, "release candidate package must be publishable");
assert.equal(packageJson.license, "Apache-2.0");
assert.equal(packageJson.type, "module");
assert.match(packageJson.engines.node, />=22/);
const distributionYaml = await readFile(resolve(root, "distribution.yaml"), "utf8");
assert.match(distributionYaml, /^version: 0\.1\.0-rc\.5$/m);
assert.match(distributionYaml, /^license: "Apache-2\.0"$/m);

const spec = JSON.parse(await readFile(resolve(root, "docs/spec/CAPABILITY-SPEC.json"), "utf8"));
assert.equal(spec.roles.length, 11, "capability contract must contain 11 roles");
assert.equal(spec.skills.length, 39, "capability contract must contain 39 skills");
assert.equal(spec.workflows.length, 8, "capability contract must contain eight workflows");
assert.equal(new Set(spec.roles).size, spec.roles.length);
assert.equal(new Set(spec.skills).size, spec.skills.length);
assert.equal(new Set(spec.workflows).size, spec.workflows.length);

const entities = JSON.parse(await readFile(resolve(root, "contracts/domain/entities.json"), "utf8"));
assert.equal(Object.keys(entities.entities).length, 11, "domain contract must define 11 control-plane record types");
assert.deepEqual(entities.scopeOrder, ["firmId", "clientId", "matterId", "runId"]);
const authority = JSON.parse(await readFile(resolve(root, "policies/authority.json"), "utf8"));
assert.equal(authority.default, "deny");
const authorityKinds = [...authority.prepareOnly, ...authority.humanOnly, ...authority.controlledExternal];
assert.equal(new Set(authorityKinds).size, authorityKinds.length, "authority classes must not overlap");
const storage = JSON.parse(await readFile(resolve(root, "contracts/storage/backend.json"), "utf8"));
assert.deepEqual(storage.persistenceBoundary.canonical, ["ledger.ndjson", "blobs"]);
for (const invariant of ["originals-never-overwritten", "ledger-append-only-hash-chain", "index-reconstructible-from-ledger", "restore-preserves-displaced-state", "migration-source-never-mutated", "path-traversal-and-symlink-denied"]) {
  assert.ok(storage.invariants.includes(invariant), `storage contract must include ${invariant}`);
}

const schemaPaths = [
  "schemas/domain/scope.schema.json",
  "schemas/domain/artifacts.schema.json",
  "schemas/control/approvals.schema.json",
  "schemas/control/effects-events.schema.json",
  "schemas/capabilities/role.schema.json",
  "schemas/capabilities/workflow.schema.json",
  "schemas/storage/index.schema.json",
  "schemas/storage/ledger.schema.json",
  "schemas/storage/migration-manifest.schema.json",
  "schemas/packs/manifest.schema.json",
  "schemas/packs/receipt.schema.json",
  "schemas/documents/canonical-document.schema.json",
  "schemas/documents/render-manifest.schema.json"
  ,"schemas/hermes/model-slots.schema.json"
  ,"schemas/hermes/browser-session.schema.json"
  ,"schemas/connectors/google-workspace.schema.json"
  ,"schemas/operations/run-state.schema.json"
  ,"schemas/operations/lawyer-workspace.schema.json"
  ,"schemas/security/pack-signature.schema.json"
];
for (const schemaPath of schemaPaths) {
  const schema = JSON.parse(await readFile(resolve(root, schemaPath), "utf8"));
  assert.equal(schema.$schema, "https://json-schema.org/draft/2020-12/schema");
  assert.match(schema.$id, /^https:\/\/openlegalworkbench\.example\.invalid\//);
  const references = JSON.stringify(schema).match(/"\$ref":"([^"]+)"/g) ?? [];
  for (const encoded of references) {
    const reference = JSON.parse(`{${encoded}}`).$ref;
    if (reference.startsWith("#")) continue;
    await access(resolve(root, schemaPath, "..", reference.split("#")[0]));
  }
}

const todos = await readFile(resolve(root, "TODOS.md"), "utf8");
const progressSection = todos.match(/## En Progreso\s+([\s\S]*?)(?=\n## )/);
assert.ok(progressSection, "TODOS must include En Progreso");
assert.equal((progressSection[1].match(/^- \[ \]/gm) ?? []).length, 1, "exactly one story must be active");

const fixtureFiles = ["firm.json", "client.json", "matter.json", "scenario.json"];
for (const file of fixtureFiles) {
  const fixture = JSON.parse(await readFile(resolve(root, "fixtures/synthetic", file), "utf8"));
  assert.equal(fixture.fixture, true, `${file} must be marked synthetic`);
  assert.doesNotMatch(JSON.stringify(fixture), /@(?!example\.(?:invalid|test))/i);
}

const license = await readFile(resolve(root, "LICENSE"), "utf8");
assert.match(license, /Apache License\s+Version 2\.0/);
assert.match(await readFile(resolve(root, "docs/compliance/LICENSE-CLEARANCE.md"), "utf8"), /Decision: Apache-2\.0/);

process.stdout.write(`${JSON.stringify({ schemaVersion: "1.0", verifier: "bootstrap", requiredFiles: requiredFiles.length, roles: spec.roles.length, skills: spec.skills.length, workflows: spec.workflows.length, domainRecordTypes: Object.keys(entities.entities).length, schemas: schemaPaths.length, activeStories: 1, private: false, license: packageJson.license, releaseCandidate: packageJson.version, ok: true }, null, 2)}\n`);
