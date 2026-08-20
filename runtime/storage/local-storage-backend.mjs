import { createHash, randomUUID } from "node:crypto";
import {
  access,
  chmod,
  copyFile,
  lstat,
  mkdir,
  open,
  readFile,
  readdir,
  rename,
  rm,
  stat,
} from "node:fs/promises";
import { homedir } from "node:os";
import { basename, dirname, isAbsolute, parse, relative, resolve, sep } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { canonicalJson, hashCanonical, immutable } from "../core/canonical-json.mjs";
import { ControlPlaneError, assertControl } from "../core/errors.mjs";
import { assertId } from "../core/ids.mjs";
import { assertSameScope, exactScope } from "../core/scope.mjs";
import { isLockContention } from "../core/lock-retry.mjs";

const shaPattern = /^[a-f0-9]{64}$/;
const backupPattern = /^bkp_[a-z0-9]{16,64}$/;

function storageId(prefix) {
  return `${prefix}_${randomUUID().replaceAll("-", "")}`;
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

async function exists(path) {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

function requiredText(value, label) {
  assertControl(typeof value === "string" && value.trim().length > 0, "INVALID_STORAGE_FIELD", `${label} is required`);
  return value.trim();
}

function validDate(value, label) {
  const date = new Date(value);
  assertControl(Number.isFinite(date.getTime()), "INVALID_STORAGE_FIELD", `${label} must be a date-time`);
  return date.toISOString();
}

function safeRelativePath(value) {
  assertControl(typeof value === "string" && value.length > 0, "INVALID_STORAGE_PATH", "relative path is required");
  assertControl(!isAbsolute(value), "PATH_TRAVERSAL", "absolute source path rejected");
  const normalized = value.split("\\").join("/");
  assertControl(normalized !== ".." && !normalized.startsWith("../") && !normalized.includes("/../"), "PATH_TRAVERSAL", "parent traversal rejected");
  assertControl(!normalized.startsWith("/"), "PATH_TRAVERSAL", "rooted source path rejected");
  return normalized;
}

function within(base, target) {
  const root = resolve(base);
  const path = resolve(target);
  return path === root || path.startsWith(`${root}${sep}`);
}

function safeJoin(base, relativePath) {
  const output = resolve(base, safeRelativePath(relativePath));
  assertControl(within(base, output), "PATH_TRAVERSAL", "path escaped storage root");
  return output;
}

async function assertNoManagedSymlink(base, target) {
  const root = resolve(base);
  const path = resolve(target);
  assertControl(within(root, path), "PATH_TRAVERSAL", "managed path escaped root");
  const segments = relative(root, path).split(sep).filter(Boolean);
  let current = root;
  for (const segment of [null, ...segments]) {
    if (segment) current = resolve(current, segment);
    if (!(await exists(current))) return;
    assertControl(!(await lstat(current)).isSymbolicLink(), "STORAGE_SYMLINK", `managed symlink rejected at ${relative(root, current) || "."}`);
  }
}

async function atomicWrite(path, data, mode = 0o600) {
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  const temporary = `${path}.tmp-${process.pid}-${randomUUID()}`;
  const handle = await open(temporary, "wx", mode);
  try {
    await handle.writeFile(data);
    await handle.sync();
  } finally {
    await handle.close();
  }
  if (!(await exists(path))) {
    await rename(temporary, path);
    return;
  }
  const previous = `${path}.previous-${process.pid}-${randomUUID()}`;
  await rename(path, previous);
  try {
    await rename(temporary, path);
    await rm(previous, { force: true }).catch(() => {});
  } catch (error) {
    if (!(await exists(path)) && await exists(previous)) await rename(previous, path);
    await rm(temporary, { force: true });
    throw error;
  }
}

async function atomicJson(path, value, mode = 0o600) {
  await atomicWrite(path, `${JSON.stringify(value, null, 2)}\n`, mode);
}

async function hashFile(path) {
  return sha256(await readFile(path));
}

async function walkFiles(root, current = root) {
  await assertNoManagedSymlink(root, current);
  const output = [];
  const entries = await readdir(current, { withFileTypes: true });
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const absolute = resolve(current, entry.name);
    const relativePath = relative(root, absolute).split(sep).join("/");
    const metadata = await lstat(absolute);
    assertControl(!metadata.isSymbolicLink(), "STORAGE_SYMLINK", `symlink rejected at ${relativePath}`);
    if (metadata.isDirectory()) output.push(...await walkFiles(root, absolute));
    else if (metadata.isFile()) output.push({ absolute, relativePath, bytes: metadata.size, mode: metadata.mode & 0o777 });
  }
  return output;
}

async function copyFiles(entries, destinationRoot) {
  for (const entry of entries) {
    const destination = safeJoin(destinationRoot, entry.relativePath);
    await assertNoManagedSymlink(destinationRoot, destination);
    await mkdir(dirname(destination), { recursive: true, mode: 0o700 });
    await copyFile(entry.absolute, destination);
    await chmod(destination, entry.mode);
  }
}

function validateWorkspaceRoot(input) {
  assertControl(typeof input === "string" && input.length > 0, "INVALID_WORKSPACE_ROOT", "workspace root is required");
  const root = resolve(input);
  assertControl(root !== parse(root).root, "INVALID_WORKSPACE_ROOT", "filesystem root is too broad");
  assertControl(root !== resolve(homedir()), "INVALID_WORKSPACE_ROOT", "user home is too broad");
  return root;
}

function normalizeBytes(bytes) {
  assertControl(Buffer.isBuffer(bytes) || bytes instanceof Uint8Array, "INVALID_BLOB", "blob bytes must be a Buffer or Uint8Array");
  return Buffer.from(bytes);
}

function matterPath(root, scope) {
  return resolve(root, "firms", scope.firmId, "clients", scope.clientId, "matters", scope.matterId, "runs", scope.runId);
}

function emptyIndex(scope) {
  const base = {
    schemaVersion: "1.0",
    scope,
    lastSequence: 0,
    lastHash: null,
    originals: {},
    originalsByIdempotency: {},
    artifactVersions: {},
    migrations: {},
    entryTypeCounts: {}
  };
  return immutable({ ...base, indexHash: hashCanonical(base) });
}

function applyLedger(scope, entries) {
  const index = JSON.parse(canonicalJson(emptyIndex(scope)));
  delete index.indexHash;
  for (const entry of entries) {
    index.lastSequence = entry.sequence;
    index.lastHash = entry.entryHash;
    index.entryTypeCounts[entry.type] = (index.entryTypeCounts[entry.type] ?? 0) + 1;
    if (entry.type === "original.stored") {
      index.originals[entry.payload.evidenceId] = entry.payload;
      index.originalsByIdempotency[entry.payload.idempotencyKey] = entry.payload.evidenceId;
    } else if (entry.type === "artifact-version.stored") {
      index.artifactVersions[`${entry.payload.artifactId}:${entry.payload.versionId}`] = entry.payload;
    } else if (entry.type === "migration.completed") {
      index.migrations[entry.payload.migrationId] = entry.payload;
    }
  }
  return immutable({ ...index, indexHash: hashCanonical(index) });
}

export class LocalStorageBackend {
  constructor({ workspaceRoot, clock = () => new Date(), lockAttempts = 5000, lockDelayMs = 2 }) {
    this.workspaceRoot = validateWorkspaceRoot(workspaceRoot);
    this.clock = clock;
    this.lockAttempts = lockAttempts;
    this.lockDelayMs = lockDelayMs;
    Object.seal(this);
  }

  async #ensureWorkspace() {
    if (await exists(this.workspaceRoot)) assertControl(!(await lstat(this.workspaceRoot)).isSymbolicLink(), "STORAGE_SYMLINK", "workspace root symlink rejected");
    await mkdir(this.workspaceRoot, { recursive: true, mode: 0o700 });
    await assertNoManagedSymlink(this.workspaceRoot, this.workspaceRoot);
    for (const relativePath of [".olw/locks", ".olw/backups", ".olw/staging", ".olw/recovery"]) {
      const path = safeJoin(this.workspaceRoot, relativePath);
      await assertNoManagedSymlink(this.workspaceRoot, path);
      await mkdir(path, { recursive: true, mode: 0o700 });
    }
  }

  #scopeKey(scope) {
    return hashCanonical(scope);
  }

  #matterRoot(scope) {
    const output = matterPath(this.workspaceRoot, scope);
    assertControl(within(this.workspaceRoot, output), "PATH_TRAVERSAL", "matter path escaped workspace");
    return output;
  }

  async #withLock(scopeInput, operation) {
    const scope = exactScope(scopeInput);
    await this.#ensureWorkspace();
    const lockRoot = safeJoin(this.workspaceRoot, `.olw/locks/${this.#scopeKey(scope)}.lock`);
    await assertNoManagedSymlink(this.workspaceRoot, lockRoot);
    let acquired = false;
    for (let attempt = 0; attempt < this.lockAttempts; attempt += 1) {
      try {
        await mkdir(lockRoot, { mode: 0o700 });
        acquired = true;
        break;
      } catch (error) {
        if (!isLockContention(error)) throw error;
        await delay(this.lockDelayMs);
      }
    }
    assertControl(acquired, "STORAGE_LOCK_TIMEOUT", "matter storage lock could not be acquired");
    try {
      await atomicJson(resolve(lockRoot, "owner.json"), { pid: process.pid, acquiredAt: this.clock().toISOString() });
      return await operation(scope);
    } finally {
      await rm(lockRoot, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
    }
  }

  async #ensureMatterLocked(scope) {
    const root = this.#matterRoot(scope);
    await assertNoManagedSymlink(this.workspaceRoot, root);
    await mkdir(resolve(root, "blobs", "sha256"), { recursive: true, mode: 0o700 });
    await assertNoManagedSymlink(this.workspaceRoot, root);
    const ledgerPath = resolve(root, "ledger.ndjson");
    if (!(await exists(ledgerPath))) await atomicWrite(ledgerPath, "", 0o600);
    const entries = await this.#readLedgerLocked(scope, root);
    const index = applyLedger(scope, entries);
    await atomicJson(resolve(root, "index.json"), index);
    return { root, entries, index };
  }

  async initializeMatter(scope) {
    return this.#withLock(scope, async (exact) => {
      const state = await this.#ensureMatterLocked(exact);
      return immutable({ scope: exact, ledgerEntries: state.entries.length, indexHash: state.index.indexHash, ok: true });
    });
  }

  async #readLedgerLocked(scope, root = this.#matterRoot(scope)) {
    const ledgerPath = resolve(root, "ledger.ndjson");
    if (!(await exists(ledgerPath))) return [];
    const text = await readFile(ledgerPath, "utf8");
    if (text.length === 0) return [];
    assertControl(text.endsWith("\n"), "STORAGE_CORRUPT", "ledger has a partial trailing record");
    const lines = text.slice(0, -1).split("\n");
    const entries = [];
    let previousHash = null;
    for (let index = 0; index < lines.length; index += 1) {
      let entry;
      try {
        entry = JSON.parse(lines[index]);
      } catch {
        throw new ControlPlaneError("STORAGE_CORRUPT", "ledger contains invalid JSON");
      }
      assertControl(entry.ledgerVersion === "1.0", "STORAGE_CORRUPT", "unsupported ledger version");
      assertSameScope(entry.scope, scope);
      assertControl(entry.sequence === index + 1, "STORAGE_CORRUPT", "ledger sequence is not contiguous");
      assertControl(entry.previousHash === previousHash, "STORAGE_CORRUPT", "ledger previous hash mismatch");
      assertControl(entry.payloadHash === hashCanonical(entry.payload), "STORAGE_CORRUPT", "ledger payload hash mismatch");
      const { entryHash, ...base } = entry;
      assertControl(entryHash === hashCanonical(base), "STORAGE_CORRUPT", "ledger entry hash mismatch");
      previousHash = entryHash;
      entries.push(immutable(entry));
    }
    return entries;
  }

  async #appendLocked(scope, root, entries, { type, actorId, payload }) {
    requiredText(actorId, "actorId");
    const previousHash = entries.length ? entries.at(-1).entryHash : null;
    const base = {
      ledgerVersion: "1.0",
      entryId: storageId("led"),
      scope,
      sequence: entries.length + 1,
      type,
      actorId,
      occurredAt: this.clock().toISOString(),
      payload: immutable(payload),
      payloadHash: hashCanonical(payload),
      previousHash
    };
    const entry = immutable({ ...base, entryHash: hashCanonical(base) });
    const handle = await open(resolve(root, "ledger.ndjson"), "a", 0o600);
    try {
      await handle.writeFile(`${canonicalJson(entry)}\n`);
      await handle.sync();
    } finally {
      await handle.close();
    }
    entries.push(entry);
    const index = applyLedger(scope, entries);
    await atomicJson(resolve(root, "index.json"), index);
    return { entry, index };
  }

  #blobPath(root, digest) {
    assertControl(shaPattern.test(digest), "INVALID_BLOB_HASH", "blob hash must be SHA-256");
    return resolve(root, "blobs", "sha256", digest.slice(0, 2), digest);
  }

  async #putBlobLocked(root, bytes) {
    const buffer = normalizeBytes(bytes);
    const digest = sha256(buffer);
    const path = this.#blobPath(root, digest);
    await assertNoManagedSymlink(root, path);
    await mkdir(dirname(path), { recursive: true, mode: 0o700 });
    if (await exists(path)) {
      assertControl(await hashFile(path) === digest, "STORAGE_CORRUPT", "existing content-addressed blob has wrong hash");
      return { blobId: `blb_${digest}`, sha256: digest, bytes: buffer.length, created: false };
    }
    const temporary = `${path}.tmp-${process.pid}-${randomUUID()}`;
    const handle = await open(temporary, "wx", 0o600);
    try {
      await handle.writeFile(buffer);
      await handle.sync();
    } finally {
      await handle.close();
    }
    try {
      assertControl(await hashFile(temporary) === digest, "STORAGE_CORRUPT", "temporary blob readback failed");
      await rename(temporary, path);
    } catch (error) {
      await rm(temporary, { force: true });
      throw error;
    }
    await chmod(path, 0o400);
    assertControl(await hashFile(path) === digest, "STORAGE_CORRUPT", "stored blob readback failed");
    return { blobId: `blb_${digest}`, sha256: digest, bytes: buffer.length, created: true };
  }

  async putOriginal({ scope, bytes, mediaType, sourceName, observedAt, actorId }) {
    return this.#withLock(scope, async (exact) => {
      const state = await this.#ensureMatterLocked(exact);
      const buffer = normalizeBytes(bytes);
      const digest = sha256(buffer);
      const normalizedActor = requiredText(actorId, "actorId");
      const normalized = {
        mediaType: requiredText(mediaType, "mediaType"),
        sourceName: requiredText(sourceName, "sourceName"),
        observedAt: validDate(observedAt, "observedAt")
      };
      const idempotencyKey = hashCanonical({ sha256: digest, ...normalized });
      const existingId = state.index.originalsByIdempotency[idempotencyKey];
      if (existingId) return immutable({ ...state.index.originals[existingId], replayed: true });
      const blob = await this.#putBlobLocked(state.root, buffer);
      const payload = {
        evidenceId: storageId("evd"),
        ...blob,
        ...normalized,
        storedAt: this.clock().toISOString(),
        idempotencyKey
      };
      await this.#appendLocked(exact, state.root, state.entries, { type: "original.stored", actorId: normalizedActor, payload });
      assertControl(await hashFile(this.#blobPath(state.root, blob.sha256)) === blob.sha256, "STORAGE_CORRUPT", "original readback failed");
      return immutable({ ...payload, replayed: false });
    });
  }

  async putArtifactVersion({ scope, artifactId, versionId, bytes, mediaType, fileName, controlContentHash, actorId }) {
    return this.#withLock(scope, async (exact) => {
      assertId(artifactId, "art");
      assertId(versionId, "ver");
      assertControl(shaPattern.test(controlContentHash), "INVALID_BLOB_HASH", "control content hash must be SHA-256");
      const state = await this.#ensureMatterLocked(exact);
      const buffer = normalizeBytes(bytes);
      const digest = sha256(buffer);
      const normalizedMediaType = requiredText(mediaType, "mediaType");
      const normalizedFileName = requiredText(fileName, "fileName");
      const normalizedActor = requiredText(actorId, "actorId");
      const key = `${artifactId}:${versionId}`;
      const existing = state.index.artifactVersions[key];
      if (existing) {
        assertControl(existing.sha256 === digest && existing.controlContentHash === controlContentHash, "IMMUTABLE_VERSION_CONFLICT", "artifact version already exists with different content");
        return immutable({ ...existing, replayed: true });
      }
      const blob = await this.#putBlobLocked(state.root, buffer);
      const payload = {
        artifactId,
        versionId,
        ...blob,
        mediaType: normalizedMediaType,
        fileName: normalizedFileName,
        controlContentHash,
        storedAt: this.clock().toISOString()
      };
      await this.#appendLocked(exact, state.root, state.entries, { type: "artifact-version.stored", actorId: normalizedActor, payload });
      return immutable({ ...payload, replayed: false });
    });
  }

  async readVerifiedBlob({ scope, blobId }) {
    return this.#withLock(scope, async (exact) => {
      const state = await this.#ensureMatterLocked(exact);
      assertControl(/^blb_[a-f0-9]{64}$/.test(blobId), "INVALID_BLOB_ID", "invalid blob id");
      const digest = blobId.slice(4);
      const referenced = Object.values(state.index.originals).some((item) => item.blobId === blobId)
        || Object.values(state.index.artifactVersions).some((item) => item.blobId === blobId);
      assertControl(referenced, "BLOB_NOT_REFERENCED", "blob is not referenced by exact scope");
      const path = this.#blobPath(state.root, digest);
      const bytes = await readFile(path);
      assertControl(sha256(bytes) === digest, "STORAGE_CORRUPT", "blob hash verification failed");
      return Buffer.from(bytes);
    });
  }

  async #verifyLocked(scope, root, { repairIndex = false } = {}) {
    const entries = await this.#readLedgerLocked(scope, root);
    const expected = applyLedger(scope, entries);
    let actual = null;
    try {
      actual = JSON.parse(await readFile(resolve(root, "index.json"), "utf8"));
    } catch {
      if (!repairIndex) throw new ControlPlaneError("INDEX_INVALID", "storage index is missing or invalid");
    }
    const indexMatches = actual && hashCanonical(actual) === hashCanonical(expected);
    if (!indexMatches) {
      if (!repairIndex) throw new ControlPlaneError("INDEX_INVALID", "storage index does not match ledger reconstruction");
      await atomicJson(resolve(root, "index.json"), expected);
    }
    const records = [...Object.values(expected.originals), ...Object.values(expected.artifactVersions)];
    const digests = [...new Set(records.map((item) => item.sha256))];
    for (const digest of digests) {
      const path = this.#blobPath(root, digest);
      assertControl(await exists(path), "STORAGE_CORRUPT", "referenced blob is missing");
      assertControl(await hashFile(path) === digest, "STORAGE_CORRUPT", "referenced blob hash mismatch");
      if (process.platform !== "win32") assertControl(((await stat(path)).mode & 0o222) === 0, "STORAGE_CORRUPT", "immutable blob is writable");
    }
    const blobRoot = resolve(root, "blobs", "sha256");
    const blobFiles = await walkFiles(blobRoot);
    assertControl(blobFiles.length === digests.length, "STORAGE_CORRUPT", "unreferenced or missing blob detected");
    for (const file of blobFiles) {
      const digest = basename(file.relativePath);
      assertControl(shaPattern.test(digest) && file.relativePath === `${digest.slice(0, 2)}/${digest}`, "STORAGE_CORRUPT", "invalid content-addressed blob path");
      assertControl(await hashFile(file.absolute) === digest, "STORAGE_CORRUPT", "content-addressed blob path does not match content");
    }
    return immutable({ ledgerEntries: entries.length, blobs: digests.length, indexHash: expected.indexHash, repairedIndex: !indexMatches && repairIndex, lastHash: expected.lastHash, ok: true });
  }

  async verifyMatter(scope, options = {}) {
    return this.#withLock(scope, async (exact) => {
      const root = this.#matterRoot(exact);
      assertControl(await exists(root), "MATTER_STORAGE_NOT_FOUND", "matter storage does not exist");
      await assertNoManagedSymlink(this.workspaceRoot, root);
      return this.#verifyLocked(exact, root, options);
    });
  }

  async rebuildIndex(scope) {
    return this.#withLock(scope, async (exact) => {
      const root = this.#matterRoot(exact);
      assertControl(await exists(root), "MATTER_STORAGE_NOT_FOUND", "matter storage does not exist");
      const entries = await this.#readLedgerLocked(exact, root);
      const index = applyLedger(exact, entries);
      await atomicJson(resolve(root, "index.json"), index);
      return immutable({ ledgerEntries: entries.length, indexHash: index.indexHash, ok: true });
    });
  }

  async backupMatter({ scope, actorId }) {
    return this.#withLock(scope, async (exact) => {
      const state = await this.#ensureMatterLocked(exact);
      await this.#verifyLocked(exact, state.root);
      const backupId = storageId("bkp");
      const normalizedActor = requiredText(actorId, "actorId");
      const scopeKey = this.#scopeKey(exact);
      const stagingRoot = safeJoin(this.workspaceRoot, `.olw/staging/${backupId}`);
      const snapshotRoot = resolve(stagingRoot, "snapshot");
      const finalRoot = safeJoin(this.workspaceRoot, `.olw/backups/${scopeKey}/${backupId}`);
      assertControl(!(await exists(stagingRoot)) && !(await exists(finalRoot)), "DUPLICATE_BACKUP", "backup id already exists");
      await assertNoManagedSymlink(this.workspaceRoot, stagingRoot);
      await assertNoManagedSymlink(this.workspaceRoot, finalRoot);
      await mkdir(snapshotRoot, { recursive: true, mode: 0o700 });
      await mkdir(resolve(snapshotRoot, "blobs", "sha256"), { recursive: true, mode: 0o700 });
      const sourceFiles = await walkFiles(state.root);
      await copyFiles(sourceFiles, snapshotRoot);
      const files = [];
      for (const file of await walkFiles(snapshotRoot)) files.push({ path: file.relativePath, bytes: file.bytes, sha256: await hashFile(file.absolute) });
      const baseManifest = { schemaVersion: "1.0", backupId, scope: exact, createdAt: this.clock().toISOString(), files };
      const manifest = immutable({ ...baseManifest, manifestHash: hashCanonical(baseManifest) });
      await atomicJson(resolve(stagingRoot, "backup-manifest.json"), manifest, 0o400);
      await mkdir(dirname(finalRoot), { recursive: true, mode: 0o700 });
      await rename(stagingRoot, finalRoot);
      const verified = await this.#verifyBackupLocked(exact, backupId);
      await this.#appendLocked(exact, state.root, state.entries, { type: "backup.created", actorId: normalizedActor, payload: { backupId } });
      return immutable({ backupId, files: files.length, manifestHash: manifest.manifestHash, verified: verified.ok, ok: true });
    });
  }

  async #verifyBackupLocked(scope, backupId) {
    assertControl(backupPattern.test(backupId), "INVALID_BACKUP_ID", "invalid backup id");
    const backupRoot = safeJoin(this.workspaceRoot, `.olw/backups/${this.#scopeKey(scope)}/${backupId}`);
    await assertNoManagedSymlink(this.workspaceRoot, backupRoot);
    const manifest = JSON.parse(await readFile(resolve(backupRoot, "backup-manifest.json"), "utf8"));
    const { manifestHash, ...base } = manifest;
    assertControl(hashCanonical(base) === manifestHash, "BACKUP_CORRUPT", "backup manifest hash mismatch");
    assertSameScope(manifest.scope, scope);
    assertControl(manifest.backupId === backupId, "BACKUP_CORRUPT", "backup id mismatch");
    const snapshotRoot = resolve(backupRoot, "snapshot");
    await this.#verifySnapshotManifest(snapshotRoot, manifest);
    await this.#verifyLocked(scope, snapshotRoot);
    return immutable({ backupId, files: manifest.files.length, manifestHash, ok: true });
  }

  async #verifySnapshotManifest(snapshotRoot, manifest) {
    const actualFiles = await walkFiles(snapshotRoot);
    const actualPaths = new Set(actualFiles.map((file) => file.relativePath));
    assertControl(actualPaths.size === actualFiles.length, "BACKUP_CORRUPT", "backup contains duplicate file paths");
    assertControl(manifest.files.length === actualFiles.length, "BACKUP_CORRUPT", "backup file set differs from manifest");
    const declaredPaths = new Set();
    for (const item of manifest.files) {
      assertControl(!declaredPaths.has(item.path), "BACKUP_CORRUPT", "backup manifest contains duplicate file paths");
      declaredPaths.add(item.path);
      assertControl(actualPaths.has(item.path), "BACKUP_CORRUPT", "backup manifest references a missing file");
      const path = safeJoin(snapshotRoot, item.path);
      await assertNoManagedSymlink(snapshotRoot, path);
      assertControl((await stat(path)).size === item.bytes, "BACKUP_CORRUPT", "backup file size mismatch");
      assertControl(await hashFile(path) === item.sha256, "BACKUP_CORRUPT", "backup file hash mismatch");
    }
  }

  async verifyBackup({ scope, backupId }) {
    return this.#withLock(scope, (exact) => this.#verifyBackupLocked(exact, backupId));
  }

  async restoreMatter({ scope, backupId, actorId }) {
    return this.#withLock(scope, async (exact) => {
      const normalizedActor = requiredText(actorId, "actorId");
      await this.#verifyBackupLocked(exact, backupId);
      const scopeKey = this.#scopeKey(exact);
      const backupRoot = safeJoin(this.workspaceRoot, `.olw/backups/${scopeKey}/${backupId}`);
      const restoreId = storageId("rst");
      const stagingRoot = safeJoin(this.workspaceRoot, `.olw/staging/${restoreId}`);
      const stagedMatter = resolve(stagingRoot, "matter");
      await assertNoManagedSymlink(this.workspaceRoot, stagingRoot);
      await mkdir(stagedMatter, { recursive: true, mode: 0o700 });
      await mkdir(resolve(stagedMatter, "blobs", "sha256"), { recursive: true, mode: 0o700 });
      const manifest = JSON.parse(await readFile(resolve(backupRoot, "backup-manifest.json"), "utf8"));
      await copyFiles(await walkFiles(resolve(backupRoot, "snapshot")), stagedMatter);
      await this.#verifySnapshotManifest(stagedMatter, manifest);
      await this.#verifyLocked(exact, stagedMatter);
      const activeRoot = this.#matterRoot(exact);
      let recoveryId = null;
      let recoveryRoot = null;
      if (await exists(activeRoot)) {
        await assertNoManagedSymlink(this.workspaceRoot, activeRoot);
        recoveryId = storageId("rec");
        recoveryRoot = safeJoin(this.workspaceRoot, `.olw/recovery/${scopeKey}/${recoveryId}`);
        await assertNoManagedSymlink(this.workspaceRoot, recoveryRoot);
        await mkdir(dirname(recoveryRoot), { recursive: true, mode: 0o700 });
        await rename(activeRoot, recoveryRoot);
      }
      try {
        await mkdir(dirname(activeRoot), { recursive: true, mode: 0o700 });
        await rename(stagedMatter, activeRoot);
      } catch (error) {
        if (recoveryRoot && !(await exists(activeRoot)) && await exists(recoveryRoot)) await rename(recoveryRoot, activeRoot);
        throw error;
      } finally {
        await rm(stagingRoot, { recursive: true, force: true });
      }
      const entries = await this.#readLedgerLocked(exact, activeRoot);
      await this.#appendLocked(exact, activeRoot, entries, { type: "storage.restored", actorId: normalizedActor, payload: { backupId, recoveryId } });
      const verified = await this.#verifyLocked(exact, activeRoot);
      return immutable({ backupId, recoveryId, ledgerEntries: verified.ledgerEntries, verified: true, ok: true });
    });
  }

  async #validateMigrationSource(sourceRootInput, manifest) {
    const sourceRoot = resolve(sourceRootInput);
    assertControl(!within(this.workspaceRoot, sourceRoot) && !within(sourceRoot, this.workspaceRoot), "MIGRATION_SOURCE_INVALID", "migration source and destination workspace must not overlap");
    assertControl(await exists(sourceRoot), "MIGRATION_SOURCE_NOT_FOUND", "migration source does not exist");
    assertControl((await lstat(sourceRoot)).isDirectory() && !(await lstat(sourceRoot)).isSymbolicLink(), "MIGRATION_SOURCE_INVALID", "migration source must be a real directory");
    assertControl(manifest?.schemaVersion === "1.0", "MIGRATION_MANIFEST_INVALID", "unsupported migration manifest");
    assertControl(/^[a-z0-9][a-z0-9._-]{2,63}$/.test(manifest.sourceId), "MIGRATION_MANIFEST_INVALID", "invalid migration source id");
    validDate(manifest.observedAt, "manifest observedAt");
    assertControl(Array.isArray(manifest.entries) && manifest.entries.length > 0, "MIGRATION_MANIFEST_INVALID", "migration manifest requires entries");
    const planned = [];
    const seen = new Set();
    for (const item of manifest.entries) {
      const sourcePath = safeRelativePath(item.sourcePath);
      assertControl(!seen.has(sourcePath), "MIGRATION_MANIFEST_INVALID", "migration manifest contains duplicate paths");
      seen.add(sourcePath);
      assertControl(shaPattern.test(item.sha256), "MIGRATION_MANIFEST_INVALID", "migration entry hash is invalid");
      const path = safeJoin(sourceRoot, sourcePath);
      await assertNoManagedSymlink(sourceRoot, path);
      const metadata = await lstat(path);
      assertControl(metadata.isFile() && !metadata.isSymbolicLink(), "MIGRATION_SOURCE_INVALID", "migration entry must be a regular file");
      const actualHash = await hashFile(path);
      assertControl(actualHash === item.sha256, "MIGRATION_HASH_MISMATCH", "migration source hash mismatch");
      planned.push({
        sourcePath,
        path,
        sha256: actualHash,
        bytes: metadata.size,
        mediaType: requiredText(item.mediaType, "mediaType"),
        sourceName: requiredText(item.sourceName, "sourceName"),
        observedAt: validDate(item.observedAt, "observedAt")
      });
    }
    const manifestHash = hashCanonical(manifest);
    return { sourceRoot, manifestHash, migrationId: `mig_${manifestHash.slice(0, 32)}`, entries: planned };
  }

  async planMigration({ scope, sourceRoot, manifest }) {
    const exact = exactScope(scope);
    const plan = await this.#validateMigrationSource(sourceRoot, manifest);
    let replayed = false;
    const root = this.#matterRoot(exact);
    if (await exists(resolve(root, "ledger.ndjson"))) {
      const entries = await this.#readLedgerLocked(exact, root);
      replayed = Boolean(applyLedger(exact, entries).migrations[plan.migrationId]);
    }
    return immutable({ migrationId: plan.migrationId, manifestHash: plan.manifestHash, entries: plan.entries.map(({ path, ...entry }) => entry), replayed, writes: 0, sourceMutations: 0, ok: true });
  }

  async executeMigration({ scope, sourceRoot, manifest, actorId }) {
    const exact = exactScope(scope);
    const normalizedActor = requiredText(actorId, "actorId");
    const plan = await this.#validateMigrationSource(sourceRoot, manifest);
    const beforeSource = {};
    for (const entry of plan.entries) beforeSource[entry.sourcePath] = entry.sha256;
    const existingState = await this.initializeMatter(exact);
    void existingState;
    const preIndex = await this.#withLock(exact, async (lockedScope) => {
      const state = await this.#ensureMatterLocked(lockedScope);
      return state.index;
    });
    if (preIndex.migrations[plan.migrationId]) return immutable({ ...preIndex.migrations[plan.migrationId], replayed: true, sourceMutations: 0, ok: true });
    const stored = [];
    for (const item of plan.entries) {
      const bytes = await readFile(item.path);
      assertControl(sha256(bytes) === item.sha256, "MIGRATION_HASH_MISMATCH", "migration source changed after planning");
      const record = await this.putOriginal({ scope: exact, bytes, mediaType: item.mediaType, sourceName: item.sourceName, observedAt: item.observedAt, actorId: normalizedActor });
      const readback = await this.readVerifiedBlob({ scope: exact, blobId: record.blobId });
      assertControl(sha256(readback) === item.sha256, "MIGRATION_READBACK_FAILED", "migration blob readback mismatch");
      stored.push({ sourcePath: item.sourcePath, evidenceId: record.evidenceId, blobId: record.blobId, sha256: item.sha256, replayed: record.replayed });
    }
    const result = await this.#withLock(exact, async (lockedScope) => {
      const state = await this.#ensureMatterLocked(lockedScope);
      const already = state.index.migrations[plan.migrationId];
      if (already) return immutable({ ...already, replayed: true, sourceMutations: 0, ok: true });
      const payload = { migrationId: plan.migrationId, manifestHash: plan.manifestHash, sourceId: manifest.sourceId, entries: stored.length, stored };
      await this.#appendLocked(lockedScope, state.root, state.entries, { type: "migration.completed", actorId: normalizedActor, payload });
      return immutable({ ...payload, replayed: false, sourceMutations: 0, ok: true });
    });
    for (const item of plan.entries) assertControl(await hashFile(item.path) === beforeSource[item.sourcePath], "MIGRATION_SOURCE_MUTATED", "migration source changed during execution");
    return result;
  }
}
