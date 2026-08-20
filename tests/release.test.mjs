import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { buildRelease } from "../scripts/build-release.mjs";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));

test("release archive, manifest, checksums and provenance are deterministic", async () => {
  const temporary = await mkdtemp(resolve(tmpdir(), "olw-release-test-"));
  try {
    const options = { sourceRoot: root, sourceCommit: "0123456789abcdef0123456789abcdef01234567", sourceEpoch: 1787097600 };
    const first = await buildRelease({ ...options, outputRoot: resolve(temporary, "first") });
    const second = await buildRelease({ ...options, outputRoot: resolve(temporary, "second") });
    assert.equal(first.archiveSha256, second.archiveSha256);
    assert.equal(first.distributionDigest, second.distributionDigest);
    assert.equal(await readFile(resolve(temporary, "first", "SHA256SUMS"), "utf8"), `${first.archiveSha256}  ${first.archive}\n`);
    const provenance = JSON.parse(await readFile(resolve(temporary, "first", "provenance.intoto.json"), "utf8"));
    assert.equal(provenance.subject[0].digest.sha256, first.archiveSha256);
    assert.equal(provenance.predicate.buildDefinition.externalParameters.sourceCommit, options.sourceCommit);
    assert.equal(provenance.predicate.buildDefinition.internalParameters.distributionDigest, first.distributionDigest);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
});
