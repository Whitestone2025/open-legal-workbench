#!/usr/bin/env node

import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { installProfile, inspectProfile } from "./olw-profile.mjs";
import { runCli } from "./olw.mjs";

const repositoryRoot = resolve(import.meta.dirname, "..");
const fixture = (name) => resolve(repositoryRoot, "fixtures", "synthetic", "operator", name);
const isolatedRoot = await mkdtemp(resolve(tmpdir(), "olw-readme-canary-"));

try {
  const english = await readFile(resolve(repositoryRoot, "README.md"), "utf8");
  const spanish = await readFile(resolve(repositoryRoot, "README.es.md"), "utf8");
  for (const text of [english, spanish]) {
    for (const token of ["Example Legal Practice", "fixtures/synthetic/operator/run-package.json", "security-doctor", "google-doctor"]) assert.ok(text.includes(token), `README is missing ${token}`);
  }

  const installed = await installProfile({ root: isolatedRoot });
  assert.equal(installed.ok, true);
  assert.equal((await inspectProfile({ root: isolatedRoot })).ok, true);
  assert.equal((await runCli(["init", "--root", isolatedRoot, "--firm-id", "frm_example001", "--firm-name", "Example Legal Practice", "--jurisdiction", "XX-DEMO"])).ok, true);
  assert.equal((await runCli(["create-client", "--root", isolatedRoot, "--file", fixture("client.json"), "--actor-id", "usr_lawyer001"])).ok, true);
  assert.equal((await runCli(["open-matter", "--root", isolatedRoot, "--file", fixture("matter.json"), "--actor-id", "usr_lawyer001"])).ok, true);
  assert.equal((await runCli(["ingest-source", "--root", isolatedRoot, "--scope-file", fixture("scope.json"), "--file", fixture("source.txt"), "--media-type", "text/plain", "--source-name", "synthetic-source", "--observed-at", "2026-01-01T00:00:00Z", "--actor-id", "usr_lawyer001"])).ok, true);
  const operation = await runCli(["run-package", "--root", isolatedRoot, "--file", fixture("run-package.json"), "--actor-id", "usr_lawyer001"]);
  assert.equal(operation.ok, true);
  assert.equal(operation.status, "awaiting-professional-approval");
  assert.equal(operation.externalEffects, 0);
  const status = await runCli(["run-status", "--root", isolatedRoot, "--scope-file", fixture("scope.json")]);
  assert.equal(status.ok, true);
  assert.equal(status.status, "awaiting-professional-approval");
  assert.equal(status.externalEffects, 0);

  process.stdout.write(`${JSON.stringify({ schemaVersion: "1.0", verifier: "readme-quickstart", languages: ["en", "es"], filesInstalled: installed.filesInstalled, stages: operation.stages, artifacts: operation.artifacts, rendered: operation.rendered, approvals: operation.approvals, externalEffects: operation.externalEffects, status: operation.status, ok: true }, null, 2)}\n`);
} finally {
  await rm(isolatedRoot, { recursive: true, force: true });
}
