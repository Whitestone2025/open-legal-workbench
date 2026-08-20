import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { chmod, lstat, mkdir, mkdtemp, readFile, rm, stat, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { hashCanonical } from "../runtime/core/canonical-json.mjs";
import { LocalStorageBackend } from "../runtime/storage/local-storage-backend.mjs";
import { isLockContention } from "../runtime/core/lock-retry.mjs";

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function expectCode(code) {
  return (error) => error?.code === code;
}

const scope = {
  firmId: "frm_store001",
  clientId: "cli_store001",
  matterId: "mat_store001",
  runId: "run_store001"
};

test("lock contention retries Windows EPERM but rejects it on other platforms", () => {
  assert.equal(isLockContention({ code: "EEXIST" }, "linux"), true);
  assert.equal(isLockContention({ code: "EPERM" }, "win32"), true);
  assert.equal(isLockContention({ code: "EPERM" }, "linux"), false);
  assert.equal(isLockContention({ code: "EACCES" }, "win32"), false);
});

function matterRoot(workspace) {
  return resolve(workspace, "firms", scope.firmId, "clients", scope.clientId, "matters", scope.matterId, "runs", scope.runId);
}

function blobPath(workspace, digest) {
  return resolve(matterRoot(workspace), "blobs", "sha256", digest.slice(0, 2), digest);
}

function backupRoot(workspace, backupId) {
  return resolve(workspace, ".olw", "backups", hashCanonical(scope), backupId);
}

async function sandbox() {
  const base = await mkdtemp(resolve(tmpdir(), "olw-storage-"));
  const workspace = resolve(base, "workspace");
  const backend = new LocalStorageBackend({ workspaceRoot: workspace, clock: () => new Date("2031-02-03T04:05:06.000Z") });
  return { base, workspace, backend };
}

async function cleanup(base) {
  await rm(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
}

test("content-addressed originals are immutable, deduplicated and provenance-aware", async () => {
  const box = await sandbox();
  try {
    const initialized = await box.backend.initializeMatter(scope);
    assert.equal(initialized.ledgerEntries, 0);
    const bytes = Buffer.from("synthetic original alpha\n");
    const first = await box.backend.putOriginal({ scope, bytes, mediaType: "text/plain", sourceName: "alpha.txt", observedAt: "2031-02-01T00:00:00Z", actorId: "records-001" });
    const replay = await box.backend.putOriginal({ scope, bytes, mediaType: "text/plain", sourceName: "alpha.txt", observedAt: "2031-02-01T00:00:00Z", actorId: "records-001" });
    const secondProvenance = await box.backend.putOriginal({ scope, bytes, mediaType: "text/plain", sourceName: "second-source.txt", observedAt: "2031-02-02T00:00:00Z", actorId: "records-001" });
    assert.equal(first.replayed, false);
    assert.equal(replay.replayed, true);
    assert.equal(replay.evidenceId, first.evidenceId);
    assert.notEqual(secondProvenance.evidenceId, first.evidenceId);
    assert.equal(secondProvenance.blobId, first.blobId);
    assert.deepEqual(await box.backend.readVerifiedBlob({ scope, blobId: first.blobId }), bytes);
    const verified = await box.backend.verifyMatter(scope);
    assert.equal(verified.ledgerEntries, 2);
    assert.equal(verified.blobs, 1);
    assert.equal((await stat(blobPath(box.workspace, first.sha256))).isFile(), true);
  } finally {
    await cleanup(box.base);
  }
});

test("artifact version key cannot be overwritten with different bytes", async () => {
  const box = await sandbox();
  try {
    const controlHash = sha256("canonical-control-model");
    const first = await box.backend.putArtifactVersion({ scope, artifactId: "art_store001", versionId: "ver_store001", bytes: Buffer.from("render-one"), mediaType: "text/plain", fileName: "draft.txt", controlContentHash: controlHash, actorId: "production-001" });
    const replay = await box.backend.putArtifactVersion({ scope, artifactId: "art_store001", versionId: "ver_store001", bytes: Buffer.from("render-one"), mediaType: "text/plain", fileName: "draft.txt", controlContentHash: controlHash, actorId: "production-001" });
    assert.equal(replay.replayed, true);
    assert.equal(replay.blobId, first.blobId);
    await assert.rejects(box.backend.putArtifactVersion({ scope, artifactId: "art_store001", versionId: "ver_store001", bytes: Buffer.from("render-two"), mediaType: "text/plain", fileName: "draft.txt", controlContentHash: controlHash, actorId: "production-001" }), expectCode("IMMUTABLE_VERSION_CONFLICT"));
    assert.equal((await box.backend.verifyMatter(scope)).ledgerEntries, 1);
  } finally {
    await cleanup(box.base);
  }
});

test("index can be rebuilt from the canonical ledger", async () => {
  const box = await sandbox();
  try {
    await box.backend.putOriginal({ scope, bytes: Buffer.from("index source"), mediaType: "text/plain", sourceName: "index.txt", observedAt: "2031-02-01T00:00:00Z", actorId: "records-001" });
    await writeFile(resolve(matterRoot(box.workspace), "index.json"), "{not-json}\n");
    await assert.rejects(box.backend.verifyMatter(scope), expectCode("INDEX_INVALID"));
    const rebuilt = await box.backend.rebuildIndex(scope);
    assert.equal(rebuilt.ledgerEntries, 1);
    assert.equal((await box.backend.verifyMatter(scope)).ok, true);
  } finally {
    await cleanup(box.base);
  }
});

test("backup and restore preserve a displaced matter in recovery", async () => {
  const box = await sandbox();
  try {
    const first = await box.backend.putOriginal({ scope, bytes: Buffer.from("before backup"), mediaType: "text/plain", sourceName: "before.txt", observedAt: "2031-02-01T00:00:00Z", actorId: "records-001" });
    const backup = await box.backend.backupMatter({ scope, actorId: "records-001" });
    assert.equal((await box.backend.verifyBackup({ scope, backupId: backup.backupId })).ok, true);
    const later = await box.backend.putOriginal({ scope, bytes: Buffer.from("after backup"), mediaType: "text/plain", sourceName: "after.txt", observedAt: "2031-02-02T00:00:00Z", actorId: "records-001" });
    const ledgerPath = resolve(matterRoot(box.workspace), "ledger.ndjson");
    await chmod(ledgerPath, 0o600);
    await writeFile(ledgerPath, "corrupt-ledger\n");
    await assert.rejects(box.backend.verifyMatter(scope), expectCode("STORAGE_CORRUPT"));
    const restored = await box.backend.restoreMatter({ scope, backupId: backup.backupId, actorId: "records-002" });
    assert.ok(restored.recoveryId);
    assert.equal(restored.verified, true);
    assert.deepEqual(await box.backend.readVerifiedBlob({ scope, blobId: first.blobId }), Buffer.from("before backup"));
    await assert.rejects(box.backend.readVerifiedBlob({ scope, blobId: later.blobId }), expectCode("BLOB_NOT_REFERENCED"));
    assert.equal((await box.backend.verifyMatter(scope)).ok, true);
    const recovery = resolve(box.workspace, ".olw", "recovery", hashCanonical(scope), restored.recoveryId);
    assert.equal((await stat(recovery)).isDirectory(), true);
    assert.equal((await readFile(resolve(recovery, "ledger.ndjson"), "utf8")), "corrupt-ledger\n");
  } finally {
    await cleanup(box.base);
  }
});

test("backup corruption and unmanifested files fail closed", async () => {
  const box = await sandbox();
  try {
    await box.backend.putOriginal({ scope, bytes: Buffer.from("backup integrity"), mediaType: "text/plain", sourceName: "integrity.txt", observedAt: "2031-02-01T00:00:00Z", actorId: "records-001" });
    const backup = await box.backend.backupMatter({ scope, actorId: "records-001" });
    const extra = resolve(backupRoot(box.workspace, backup.backupId), "snapshot", "unmanifested.txt");
    await writeFile(extra, "not declared\n");
    await assert.rejects(box.backend.verifyBackup({ scope, backupId: backup.backupId }), expectCode("BACKUP_CORRUPT"));
    await assert.rejects(box.backend.restoreMatter({ scope, backupId: backup.backupId, actorId: "records-002" }), expectCode("BACKUP_CORRUPT"));
  } finally {
    await cleanup(box.base);
  }
});

test("an empty matter can be backed up and restored with its storage shape intact", async () => {
  const box = await sandbox();
  try {
    await box.backend.initializeMatter(scope);
    const backup = await box.backend.backupMatter({ scope, actorId: "records-001" });
    const restored = await box.backend.restoreMatter({ scope, backupId: backup.backupId, actorId: "records-002" });
    assert.equal(restored.verified, true);
    const verified = await box.backend.verifyMatter(scope);
    assert.equal(verified.blobs, 0);
    assert.equal(verified.ledgerEntries, 1);
    assert.equal((await stat(resolve(matterRoot(box.workspace), "blobs", "sha256"))).isDirectory(), true);
  } finally {
    await cleanup(box.base);
  }
});

test("concurrent original ingestion preserves one contiguous ledger and one effect per identity", async () => {
  const box = await sandbox();
  try {
    const identical = await Promise.all(Array.from({ length: 20 }, () => box.backend.putOriginal({ scope, bytes: Buffer.from("same concurrent source"), mediaType: "text/plain", sourceName: "same.txt", observedAt: "2031-02-01T00:00:00Z", actorId: "records-concurrent" })));
    assert.equal(new Set(identical.map((item) => item.evidenceId)).size, 1);
    assert.equal(identical.filter((item) => !item.replayed).length, 1);
    const unique = await Promise.all(Array.from({ length: 20 }, (_, index) => box.backend.putOriginal({ scope, bytes: Buffer.from(`unique-${index}`), mediaType: "text/plain", sourceName: `unique-${index}.txt`, observedAt: "2031-02-01T00:00:00Z", actorId: "records-concurrent" })));
    assert.equal(new Set(unique.map((item) => item.evidenceId)).size, 20);
    const verified = await box.backend.verifyMatter(scope);
    assert.equal(verified.ledgerEntries, 21);
    assert.equal(verified.blobs, 21);
  } finally {
    await cleanup(box.base);
  }
});

test("blob corruption is detected on read and full verification", async () => {
  const box = await sandbox();
  try {
    const original = await box.backend.putOriginal({ scope, bytes: Buffer.from("blob integrity"), mediaType: "text/plain", sourceName: "blob.txt", observedAt: "2031-02-01T00:00:00Z", actorId: "records-001" });
    const path = blobPath(box.workspace, original.sha256);
    await chmod(path, 0o600);
    await writeFile(path, "tampered blob");
    await assert.rejects(box.backend.readVerifiedBlob({ scope, blobId: original.blobId }), expectCode("STORAGE_CORRUPT"));
    await assert.rejects(box.backend.verifyMatter(scope), expectCode("STORAGE_CORRUPT"));
  } finally {
    await cleanup(box.base);
  }
});

test("unreferenced content-addressed blobs and invalid actors fail closed", async () => {
  const box = await sandbox();
  try {
    await assert.rejects(box.backend.putOriginal({ scope, bytes: Buffer.from("must not persist"), mediaType: "text/plain", sourceName: "invalid.txt", observedAt: "2031-02-01T00:00:00Z", actorId: "" }), expectCode("INVALID_STORAGE_FIELD"));
    assert.equal((await box.backend.verifyMatter(scope)).blobs, 0);
    const bytes = Buffer.from("unreferenced blob");
    const digest = sha256(bytes);
    const path = blobPath(box.workspace, digest);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, bytes);
    await chmod(path, 0o400);
    await assert.rejects(box.backend.verifyMatter(scope), expectCode("STORAGE_CORRUPT"));
  } finally {
    await cleanup(box.base);
  }
});

test("migration dry-run writes nothing and execution is source-immutable and idempotent", async () => {
  const box = await sandbox();
  try {
    const sourceRoot = resolve(box.base, "migration-source");
    await mkdir(resolve(sourceRoot, "nested"), { recursive: true });
    const files = [
      { sourcePath: "one.txt", bytes: Buffer.from("migration one"), sourceName: "one.txt" },
      { sourcePath: "nested/two.txt", bytes: Buffer.from("migration two"), sourceName: "two.txt" }
    ];
    for (const item of files) await writeFile(resolve(sourceRoot, item.sourcePath), item.bytes);
    const manifest = {
      schemaVersion: "1.0",
      sourceId: "synthetic-source-001",
      observedAt: "2031-02-01T00:00:00Z",
      entries: files.map((item) => ({ sourcePath: item.sourcePath, sha256: sha256(item.bytes), mediaType: "text/plain", sourceName: item.sourceName, observedAt: "2031-02-01T00:00:00Z" }))
    };
    const before = Object.fromEntries(await Promise.all(files.map(async (item) => [item.sourcePath, sha256(await readFile(resolve(sourceRoot, item.sourcePath)))])));
    const plan = await box.backend.planMigration({ scope, sourceRoot, manifest });
    assert.equal(plan.writes, 0);
    assert.equal(plan.sourceMutations, 0);
    await assert.rejects(lstat(box.workspace), /ENOENT/);
    const result = await box.backend.executeMigration({ scope, sourceRoot, manifest, actorId: "migration-001" });
    assert.equal(result.entries, 2);
    assert.equal(result.replayed, false);
    const replay = await box.backend.executeMigration({ scope, sourceRoot, manifest, actorId: "migration-001" });
    assert.equal(replay.replayed, true);
    assert.equal((await box.backend.planMigration({ scope, sourceRoot, manifest })).replayed, true);
    assert.equal((await box.backend.verifyMatter(scope)).ledgerEntries, 3);
    for (const item of files) assert.equal(sha256(await readFile(resolve(sourceRoot, item.sourcePath))), before[item.sourcePath]);
  } finally {
    await cleanup(box.base);
  }
});

test("migration traversal and symlink entries are rejected before destination writes", async () => {
  const box = await sandbox();
  try {
    const sourceRoot = resolve(box.base, "unsafe-source");
    const outside = resolve(box.base, "outside.txt");
    await mkdir(sourceRoot, { recursive: true });
    await writeFile(outside, "outside\n");
    await symlink(outside, resolve(sourceRoot, "linked.txt"));
    const baseManifest = { schemaVersion: "1.0", sourceId: "unsafe-source-001", observedAt: "2031-02-01T00:00:00Z" };
    await assert.rejects(box.backend.planMigration({ scope, sourceRoot, manifest: { ...baseManifest, entries: [{ sourcePath: "../outside.txt", sha256: sha256("outside\n"), mediaType: "text/plain", sourceName: "outside.txt", observedAt: "2031-02-01T00:00:00Z" }] } }), expectCode("PATH_TRAVERSAL"));
    await assert.rejects(box.backend.planMigration({ scope, sourceRoot, manifest: { ...baseManifest, entries: [{ sourcePath: "linked.txt", sha256: sha256("outside\n"), mediaType: "text/plain", sourceName: "linked.txt", observedAt: "2031-02-01T00:00:00Z" }] } }), expectCode("STORAGE_SYMLINK"));
    await assert.rejects(lstat(box.workspace), /ENOENT/);
    assert.equal(await readFile(outside, "utf8"), "outside\n");
  } finally {
    await cleanup(box.base);
  }
});

test("migration source cannot overlap the managed destination workspace", async () => {
  const box = await sandbox();
  try {
    const manifest = {
      schemaVersion: "1.0",
      sourceId: "overlap-source-001",
      observedAt: "2031-02-01T00:00:00Z",
      entries: [{ sourcePath: "source.txt", sha256: sha256("source"), mediaType: "text/plain", sourceName: "source.txt", observedAt: "2031-02-01T00:00:00Z" }]
    };
    await assert.rejects(box.backend.planMigration({ scope, sourceRoot: box.workspace, manifest }), expectCode("MIGRATION_SOURCE_INVALID"));
  } finally {
    await cleanup(box.base);
  }
});

test("workspace symlink and broad roots are rejected", async () => {
  const box = await sandbox();
  try {
    assert.throws(() => new LocalStorageBackend({ workspaceRoot: "/" }), expectCode("INVALID_WORKSPACE_ROOT"));
    const real = resolve(box.base, "real-workspace");
    const linked = resolve(box.base, "linked-workspace");
    await mkdir(real);
    await symlink(real, linked, process.platform === "win32" ? "junction" : "dir");
    const backend = new LocalStorageBackend({ workspaceRoot: linked });
    await assert.rejects(backend.initializeMatter(scope), expectCode("STORAGE_SYMLINK"));
  } finally {
    await cleanup(box.base);
  }
});
