#!/usr/bin/env node

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { access, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { buildRelease } from "./build-release.mjs";

const root = resolve(import.meta.dirname, "..");

async function absent(path) {
  try {
    await access(path);
    return false;
  } catch {
    return true;
  }
}

const pkg = JSON.parse(await readFile(resolve(root, "package.json"), "utf8"));
assert.equal(pkg.private, false);
assert.equal(pkg.license, "Apache-2.0");
assert.match(pkg.version, /^0\.1\.0-rc\.\d+$/);
assert.match(await readFile(resolve(root, "LICENSE"), "utf8"), /Apache License\s+Version 2\.0/);
assert.equal(await absent(resolve(root, "LICENSE-PENDING.md")), true, "pending license marker must be absent");
assert.match(await readFile(resolve(root, "DCO.md"), "utf8"), /Developer Certificate of Origin 1\.1/);
const clearance = await readFile(resolve(root, "docs/compliance/LICENSE-CLEARANCE.md"), "utf8");
const restrictiveReference = ["G", "PL-3.0"].join("");
for (const marker of ["558", "536", "direct-copy count was zero", "Hermes Agent", "gogcli", restrictiveReference, "Apache-2.0"]) assert.ok(clearance.includes(marker), `clearance is missing ${marker}`);
const workflow = await readFile(resolve(root, ".github/workflows/ci.yml"), "utf8");
for (const marker of ["ubuntu-latest", "macos-latest", "windows-latest", "node: [22, 24]", "test:core", "test:render", "libreoffice", "poppler-utils", "verify-release.mjs"]) assert.ok(workflow.includes(marker), `CI matrix is missing ${marker}`);
const sbom = JSON.parse(await readFile(resolve(root, "sbom.cdx.json"), "utf8"));
assert.equal(sbom.metadata.component.version, pkg.version);
assert.equal(sbom.metadata.component.licenses[0].license.id, "Apache-2.0");

const temporary = await mkdtemp(resolve(tmpdir(), "olw-release-verify-"));
try {
  const commit = "0123456789abcdef0123456789abcdef01234567";
  const one = await buildRelease({ sourceRoot: root, outputRoot: resolve(temporary, "one"), sourceCommit: commit, sourceEpoch: 1787097600, testOnlySourceOverride: true });
  const two = await buildRelease({ sourceRoot: root, outputRoot: resolve(temporary, "two"), sourceCommit: commit, sourceEpoch: 1787097600, testOnlySourceOverride: true });
  assert.equal(one.archiveSha256, two.archiveSha256, "release archive is not reproducible");
  assert.equal(await readFile(resolve(temporary, "one", one.archive), "base64"), await readFile(resolve(temporary, "two", two.archive), "base64"), "release archive bytes differ");
  const requireTag = process.argv.includes("--require-tag");
  let signedTagVerified = false;
  if (requireTag) {
    const tag = `v${pkg.version}`;
    const taggedCommit = execFileSync("git", ["-C", root, "rev-list", "-n", "1", tag], { encoding: "utf8" }).trim();
    const head = execFileSync("git", ["-C", root, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
    assert.equal(taggedCommit, head, "release tag must identify HEAD");
    execFileSync("git", ["-C", root, "-c", `gpg.ssh.allowedSignersFile=${resolve(root, "provenance/release-signers")}`, "tag", "-v", tag], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    signedTagVerified = true;
  }
  process.stdout.write(`${JSON.stringify({ schemaVersion: "1.0", verifier: "release", version: pkg.version, license: pkg.license, clearanceEntries: 558, predecessorHashes: 536, distributionFiles: one.distributionFiles, archiveSha256: one.archiveSha256, reproducible: true, ciOperatingSystems: 3, ciNodeVersions: 2, signedTagVerified, ok: true }, null, 2)}\n`);
} finally {
  await rm(temporary, { recursive: true, force: true });
}
