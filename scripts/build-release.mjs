#!/usr/bin/env node

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { collectDistribution } from "./olw-profile.mjs";

const moduleRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])]));
  return value;
}

function canonicalJson(value) {
  return `${JSON.stringify(canonical(value), null, 2)}\n`;
}

function git(sourceRoot, args, fallback) {
  try {
    return execFileSync("git", ["-C", sourceRoot, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return fallback;
  }
}

export function assertReleaseSourceState({ commit, epoch, status }) {
  assert.match(commit, /^[a-f0-9]{40}$/, "release source must resolve to one exact Git commit");
  assert.ok(Number.isSafeInteger(epoch) && epoch >= 0, "source epoch must be a non-negative integer");
  assert.ok(status === "", "release source worktree must be clean, including untracked files");
  return Object.freeze({ commit, epoch });
}

export function assertReleaseFilesTracked({ paths, trackedPaths }) {
  const tracked = trackedPaths instanceof Set ? trackedPaths : new Set(trackedPaths);
  const missing = [...paths].filter((path) => !tracked.has(path)).sort();
  assert.deepEqual(missing, [], `release distribution contains files not tracked by Git: ${missing.join(", ")}`);
  return true;
}

function liveTrackedPaths(root) {
  const output = execFileSync("git", ["-C", root, "ls-files", "-z"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  return new Set(output.split("\0").filter(Boolean));
}

function liveReleaseSourceState(root) {
  return assertReleaseSourceState({
    commit: git(root, ["rev-parse", "HEAD"], "not-a-git-commit"),
    epoch: Number(git(root, ["show", "-s", "--format=%ct", "HEAD"], "-1")),
    status: git(root, ["status", "--porcelain=v1", "--untracked-files=all"], "git-status-unavailable")
  });
}

function octal(value, width) {
  const encoded = Math.max(0, value).toString(8);
  assert.ok(encoded.length <= width - 1, `tar value ${value} exceeds field`);
  return `${encoded.padStart(width - 1, "0")}\0`;
}

function writeText(buffer, offset, width, value) {
  const encoded = Buffer.from(value, "utf8");
  assert.ok(encoded.length <= width, `tar field too long: ${value}`);
  encoded.copy(buffer, offset);
}

function splitTarPath(path) {
  if (Buffer.byteLength(path) <= 100) return { name: path, prefix: "" };
  for (let index = path.lastIndexOf("/"); index > 0; index = path.lastIndexOf("/", index - 1)) {
    const prefix = path.slice(0, index);
    const name = path.slice(index + 1);
    if (Buffer.byteLength(name) <= 100 && Buffer.byteLength(prefix) <= 155) return { name, prefix };
  }
  throw new Error(`release path cannot be represented in ustar: ${path}`);
}

function tarHeader(path, size, mode) {
  const header = Buffer.alloc(512);
  const { name, prefix } = splitTarPath(path);
  writeText(header, 0, 100, name);
  writeText(header, 100, 8, octal(mode, 8));
  writeText(header, 108, 8, octal(0, 8));
  writeText(header, 116, 8, octal(0, 8));
  writeText(header, 124, 12, octal(size, 12));
  writeText(header, 136, 12, octal(0, 12));
  header.fill(0x20, 148, 156);
  header[156] = 0x30;
  writeText(header, 257, 6, "ustar\0");
  writeText(header, 263, 2, "00");
  writeText(header, 345, 155, prefix);
  const sum = header.reduce((total, byte) => total + byte, 0);
  writeText(header, 148, 8, `${sum.toString(8).padStart(6, "0")}\0 `);
  return header;
}

function makeTar(entries) {
  const blocks = [];
  for (const entry of [...entries].sort((a, b) => a.path.localeCompare(b.path))) {
    blocks.push(tarHeader(entry.path, entry.content.length, entry.mode));
    blocks.push(entry.content);
    const remainder = entry.content.length % 512;
    if (remainder) blocks.push(Buffer.alloc(512 - remainder));
  }
  blocks.push(Buffer.alloc(1024));
  return Buffer.concat(blocks);
}

export async function buildRelease({ sourceRoot = moduleRoot, outputRoot, sourceCommit, sourceEpoch, testOnlySourceOverride = false } = {}) {
  assert.ok(outputRoot, "release output root is required");
  const root = resolve(sourceRoot);
  const output = resolve(outputRoot);
  const distribution = await collectDistribution(root);
  assert.match(distribution.version, /^0\.1\.0-rc\.\d+$/, "only a release candidate may be packaged by this recipe");
  const liveSource = sourceCommit === undefined && sourceEpoch === undefined ? liveReleaseSourceState(root) : null;
  assert.ok(liveSource || testOnlySourceOverride === true, "source identity overrides are test-only; public builds must use a clean live Git source");
  if (liveSource) assertReleaseFilesTracked({ paths: distribution.entries.map((entry) => entry.relativePath), trackedPaths: liveTrackedPaths(root) });
  const commit = liveSource?.commit ?? sourceCommit;
  const epoch = liveSource?.epoch ?? Number(sourceEpoch);
  assert.match(commit, /^[a-f0-9]{40}$/, "source commit must be exact");
  assert.ok(Number.isSafeInteger(epoch) && epoch >= 0, "source epoch must be a non-negative integer");
  const prefix = `open-legal-workbench-${distribution.version}`;
  const files = [];
  for (const entry of distribution.entries) {
    files.push({ path: `${prefix}/${entry.relativePath}`, content: await readFile(entry.absolute), mode: entry.mode });
  }
  const releaseManifest = {
    schemaVersion: "1.0",
    name: "open-legal-workbench",
    version: distribution.version,
    license: "Apache-2.0",
    sourceCommit: commit,
    sourceEpoch: epoch,
    distributionDigest: distribution.digest,
    files: distribution.files
  };
  const manifestBuffer = Buffer.from(canonicalJson(releaseManifest));
  files.push({ path: `${prefix}/RELEASE-MANIFEST.json`, content: manifestBuffer, mode: 0o644 });
  const archive = gzipSync(makeTar(files), { level: 9, mtime: 0 });
  const archiveName = `${prefix}.tar.gz`;
  const archiveDigest = sha256(archive);
  const sbomDigest = sha256(await readFile(resolve(root, "sbom.cdx.json")));
  const provenance = {
    _type: "https://in-toto.io/Statement/v1",
    subject: [{ name: archiveName, digest: { sha256: archiveDigest } }],
    predicateType: "https://slsa.dev/provenance/v1",
    predicate: {
      buildDefinition: {
        buildType: "https://openlegalworkbench.example.invalid/build/profile-distribution/v1",
        externalParameters: { version: distribution.version, sourceCommit: commit, sourceEpoch: epoch },
        internalParameters: { distributionDigest: distribution.digest },
        resolvedDependencies: [{ uri: "git+local:open-legal-workbench", digest: { gitCommit: commit } }, { uri: "sbom:sbom.cdx.json", digest: { sha256: sbomDigest } }]
      },
      runDetails: { builder: { id: "https://openlegalworkbench.example.invalid/builders/deterministic-node-tar-v1" }, metadata: { invocationId: `${commit}:${distribution.digest}` } }
    }
  };
  await mkdir(output, { recursive: true });
  await writeFile(resolve(output, archiveName), archive, { mode: 0o644 });
  await writeFile(resolve(output, "SHA256SUMS"), `${archiveDigest}  ${archiveName}\n`, { mode: 0o644 });
  await writeFile(resolve(output, "release-manifest.json"), canonicalJson(releaseManifest), { mode: 0o644 });
  await writeFile(resolve(output, "provenance.intoto.json"), canonicalJson(provenance), { mode: 0o644 });
  return { schemaVersion: "1.0", version: distribution.version, sourceCommit: commit, sourceEpoch: epoch, distributionFiles: Object.keys(distribution.files).length, distributionDigest: distribution.digest, archive: archiveName, archiveBytes: archive.length, archiveSha256: archiveDigest, sbomSha256: sbomDigest, output: basename(output), deterministicRecipe: true, ok: true };
}

function parseArgs(argv) {
  const index = argv.indexOf("--output");
  return { outputRoot: index >= 0 ? argv[index + 1] : resolve(moduleRoot, "dist", "release") };
}

const invoked = process.argv[1] ? realpathSync(process.argv[1]) : "";
if (invoked && invoked === realpathSync(fileURLToPath(import.meta.url))) {
  const result = await buildRelease(parseArgs(process.argv.slice(2)));
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
}
