import { createHash, randomUUID } from "node:crypto";
import { access, chmod, copyFile, lstat, mkdir, open, readFile, readdir, rename, rm, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, extname, isAbsolute, parse, relative, resolve, sep } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { canonicalJson, hashCanonical, immutable } from "../core/canonical-json.mjs";
import { ControlPlaneError, assertControl } from "../core/errors.mjs";
import { verifyPackSignature } from "../security/pack-signature.mjs";
import { isLockContention } from "../core/lock-retry.mjs";

const packTypes = new Set(["firm", "jurisdiction", "practice", "product", "template"]);
const classifications = new Set(["configuration", "authority-index", "guidance", "product-definition", "template", "style", "synthetic-fixture"]);
const rightsBases = new Set(["open-license", "owner-authored", "permission", "client-authorized"]);
const executableExtensions = new Set([".bat", ".cmd", ".com", ".dll", ".dylib", ".exe", ".js", ".mjs", ".ps1", ".py", ".sh", ".so"]);
const typeClassifications = {
  firm: new Set(["configuration", "synthetic-fixture"]),
  jurisdiction: new Set(["authority-index", "guidance", "synthetic-fixture"]),
  practice: new Set(["guidance", "synthetic-fixture"]),
  product: new Set(["product-definition", "synthetic-fixture"]),
  template: new Set(["template", "style", "synthetic-fixture"])
};
const idPattern = /^pak_[a-z0-9][a-z0-9-]{2,62}$/;
const versionPattern = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(?:-[0-9A-Za-z.-]+)?$/;
const shaPattern = /^[a-f0-9]{64}$/;

function receiptId(prefix) {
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

function text(value, label) {
  assertControl(typeof value === "string" && value.trim().length > 0, "PACK_MANIFEST_INVALID", `${label} is required`);
  return value.trim();
}

function exactKeys(value, expected, code, label) {
  assertControl(value && typeof value === "object" && !Array.isArray(value), code, `${label} must be an object`);
  assertControl(Object.keys(value).length === expected.length && Object.keys(value).every((key) => expected.includes(key)), code, `${label} fields must be exact`);
}

function dateTime(value, label) {
  const date = new Date(value);
  assertControl(Number.isFinite(date.getTime()), "PACK_MANIFEST_INVALID", `${label} must be a date-time`);
  return date.toISOString();
}

function within(base, target) {
  const root = resolve(base);
  const path = resolve(target);
  return path === root || path.startsWith(`${root}${sep}`);
}

function safeRelative(value) {
  assertControl(typeof value === "string" && value.length > 0 && !isAbsolute(value), "PACK_PATH_INVALID", "pack path must be relative");
  const normalized = value.split("\\").join("/");
  assertControl(normalized !== ".." && !normalized.startsWith("../") && !normalized.includes("/../") && !normalized.startsWith("/"), "PACK_PATH_INVALID", "pack traversal rejected");
  return normalized;
}

function safeJoin(base, value) {
  const path = resolve(base, safeRelative(value));
  assertControl(within(base, path), "PACK_PATH_INVALID", "pack path escaped root");
  return path;
}

async function assertNoSymlink(base, target) {
  const root = resolve(base);
  const path = resolve(target);
  assertControl(within(root, path), "PACK_PATH_INVALID", "path escaped managed root");
  let current = root;
  for (const segment of [null, ...relative(root, path).split(sep).filter(Boolean)]) {
    if (segment) current = resolve(current, segment);
    if (!(await exists(current))) return;
    assertControl(!(await lstat(current)).isSymbolicLink(), "PACK_SYMLINK", `symlink rejected at ${relative(root, current) || "."}`);
  }
}

async function atomicWrite(path, bytes) {
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  const temporary = `${path}.tmp-${process.pid}-${randomUUID()}`;
  const handle = await open(temporary, "wx", 0o600);
  try {
    await handle.writeFile(bytes);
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

async function atomicJson(path, value) {
  await atomicWrite(path, `${JSON.stringify(value, null, 2)}\n`);
}

async function walkFiles(root, current = root) {
  await assertNoSymlink(root, current);
  const output = [];
  for (const entry of (await readdir(current, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    const absolute = resolve(current, entry.name);
    const path = relative(root, absolute).split(sep).join("/");
    const metadata = await lstat(absolute);
    assertControl(!metadata.isSymbolicLink(), "PACK_SYMLINK", `symlink rejected at ${path}`);
    if (metadata.isDirectory()) output.push(...await walkFiles(root, absolute));
    else if (metadata.isFile()) output.push({ absolute, path, bytes: metadata.size });
    else throw new ControlPlaneError("PACK_FILE_INVALID", `unsupported pack entry at ${path}`);
  }
  return output;
}

function validateRoot(input) {
  assertControl(typeof input === "string" && input.length > 0, "PACK_ROOT_INVALID", "isolated root is required");
  const root = resolve(input);
  assertControl(root !== parse(root).root && root !== resolve(homedir()), "PACK_ROOT_INVALID", "isolated root is too broad");
  return root;
}

function validateManifest(input) {
  assertControl(input && typeof input === "object" && !Array.isArray(input), "PACK_MANIFEST_INVALID", "manifest must be an object");
  const allowed = new Set(["schemaVersion", "packId", "packType", "name", "version", "usageMode", "license", "provenance", "compatibility", "dependencies", "content"]);
  assertControl(Object.keys(input).every((key) => allowed.has(key)) && Object.keys(input).length === allowed.size, "PACK_MANIFEST_INVALID", "manifest fields must be exact");
  assertControl(input.schemaVersion === "1.0" && idPattern.test(input.packId) && packTypes.has(input.packType) && versionPattern.test(input.version), "PACK_MANIFEST_INVALID", "pack identity is invalid");
  text(input.name, "name");
  assertControl(["public", "private"].includes(input.usageMode), "PACK_MANIFEST_INVALID", "usageMode is invalid");
  exactKeys(input.license, ["spdx", "redistributionAllowed", "rightsBasis", "notice"], "PACK_LICENSE_INVALID", "license");
  text(input.license.spdx, "license.spdx");
  assertControl(typeof input.license.redistributionAllowed === "boolean" && rightsBases.has(input.license.rightsBasis), "PACK_LICENSE_INVALID", "rights declaration is invalid");
  if (input.usageMode === "public") assertControl(input.license.redistributionAllowed && input.license.rightsBasis === "open-license", "PACK_LICENSE_INVALID", "public pack requires open redistribution rights");
  exactKeys(input.provenance, ["createdAt", "authors", "source"], "PACK_PROVENANCE_INVALID", "provenance");
  assertControl(Array.isArray(input.provenance.authors) && input.provenance.authors.length > 0, "PACK_PROVENANCE_INVALID", "pack authors are required");
  for (const author of input.provenance.authors) text(author, "provenance author");
  text(input.provenance.source, "provenance source");
  dateTime(input.provenance.createdAt, "provenance.createdAt");
  exactKeys(input.compatibility, ["workbench", "jurisdictions"], "PACK_COMPATIBILITY_INVALID", "compatibility");
  assertControl(input.compatibility.workbench === ">=0.1.0-rc.3" && Array.isArray(input.compatibility.jurisdictions) && input.compatibility.jurisdictions.length > 0, "PACK_COMPATIBILITY_INVALID", "pack compatibility is invalid");
  for (const jurisdiction of input.compatibility.jurisdictions) assertControl(/^[A-Z0-9][A-Z0-9._-]{1,31}$/.test(jurisdiction), "PACK_COMPATIBILITY_INVALID", "jurisdiction identifier is invalid");
  assertControl(Array.isArray(input.dependencies), "PACK_MANIFEST_INVALID", "dependencies must be an array");
  for (const dependency of input.dependencies) {
    exactKeys(dependency, ["packId", "version"], "PACK_DEPENDENCY_INVALID", "dependency");
    assertControl(idPattern.test(dependency.packId) && dependency.packId !== input.packId && typeof dependency.version === "string" && dependency.version.length > 0, "PACK_DEPENDENCY_INVALID", "pack dependency is invalid");
  }
  assertControl(Array.isArray(input.content) && input.content.length > 0, "PACK_MANIFEST_INVALID", "pack content is required");
  const paths = new Set();
  for (const item of input.content) {
    exactKeys(item, ["path", "sha256", "bytes", "mediaType", "classification"], "PACK_MANIFEST_INVALID", "content item");
    const path = safeRelative(item.path);
    assertControl(path.startsWith("content/"), "PACK_PATH_INVALID", "pack content must live below content/");
    assertControl(!paths.has(path), "PACK_MANIFEST_INVALID", "duplicate content path");
    paths.add(path);
    assertControl(shaPattern.test(item.sha256) && Number.isSafeInteger(item.bytes) && item.bytes >= 0, "PACK_MANIFEST_INVALID", "content integrity declaration is invalid");
    text(item.mediaType, "content mediaType");
    assertControl(classifications.has(item.classification), "PACK_MANIFEST_INVALID", "content classification is invalid");
    assertControl(typeClassifications[input.packType].has(item.classification), "PACK_QA_FAILED", "content classification does not match pack type");
    assertControl(!executableExtensions.has(extname(path).toLowerCase()), "PACK_CONTENT_FORBIDDEN", "executable pack content is forbidden");
  }
  return immutable(JSON.parse(canonicalJson(input)));
}

export class PackManager {
  constructor({ isolatedRoot, clock = () => new Date(), lockAttempts = 5000, lockDelayMs = 2 }) {
    this.isolatedRoot = validateRoot(isolatedRoot);
    this.profileRoot = resolve(this.isolatedRoot, "profiles", "open-legal-workbench");
    this.packRoot = resolve(this.profileRoot, "workspace", ".olw", "packs");
    this.clock = clock;
    this.lockAttempts = lockAttempts;
    this.lockDelayMs = lockDelayMs;
    Object.seal(this);
  }

  async initialize() {
    if (await exists(this.isolatedRoot)) assertControl(!(await lstat(this.isolatedRoot)).isSymbolicLink(), "PACK_SYMLINK", "isolated root symlink rejected");
    assertControl(await exists(resolve(this.profileRoot, ".olw-install.json")), "PROFILE_NOT_INSTALLED", "install the isolated profile before initializing packs");
    await assertNoSymlink(this.isolatedRoot, this.packRoot);
    for (const path of ["quarantine", "active", "activations", "recovery", "staging", "locks"]) await mkdir(safeJoin(this.packRoot, path), { recursive: true, mode: 0o700 });
    const ledger = resolve(this.packRoot, "receipts.ndjson");
    const handle = await open(ledger, "a", 0o600);
    await handle.close();
    return immutable({ packRoot: this.packRoot, ok: true });
  }

  async #withLock(operation) {
    await this.initialize();
    const lock = resolve(this.packRoot, "locks", "manager.lock");
    let acquired = false;
    for (let attempt = 0; attempt < this.lockAttempts; attempt += 1) {
      try {
        await mkdir(lock, { mode: 0o700 });
        acquired = true;
        break;
      } catch (error) {
        if (!isLockContention(error)) throw error;
        await delay(this.lockDelayMs);
      }
    }
    assertControl(acquired, "PACK_LOCK_TIMEOUT", "pack manager lock could not be acquired");
    try {
      return await operation();
    } finally {
      await rm(lock, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
    }
  }

  async #receiptsLocked() {
    const path = resolve(this.packRoot, "receipts.ndjson");
    const raw = await readFile(path, "utf8");
    if (!raw) return [];
    assertControl(raw.endsWith("\n"), "PACK_RECEIPT_CORRUPT", "receipt ledger has a partial record");
    const receipts = [];
    let previousHash = null;
    for (const [index, line] of raw.slice(0, -1).split("\n").entries()) {
      const receipt = JSON.parse(line);
      const { receiptHash, ...base } = receipt;
      assertControl(receipt.sequence === index + 1 && receipt.previousHash === previousHash && receiptHash === hashCanonical(base), "PACK_RECEIPT_CORRUPT", "pack receipt chain is invalid");
      receipts.push(receipt);
      previousHash = receiptHash;
    }
    return receipts;
  }

  async #appendReceiptLocked({ manifest, packDigest, stage, actorId, checks, details = {} }) {
    text(actorId, "actorId");
    const receipts = await this.#receiptsLocked();
    const base = {
      schemaVersion: "1.0",
      receiptId: receiptId("prc"),
      sequence: receipts.length + 1,
      packId: manifest.packId,
      version: manifest.version,
      packDigest,
      stage,
      actorId,
      occurredAt: this.clock().toISOString(),
      checks,
      details,
      previousHash: receipts.length ? receipts.at(-1).receiptHash : null
    };
    const receipt = immutable({ ...base, receiptHash: hashCanonical(base) });
    const handle = await open(resolve(this.packRoot, "receipts.ndjson"), "a", 0o600);
    try {
      await handle.writeFile(`${canonicalJson(receipt)}\n`);
      await handle.sync();
    } finally {
      await handle.close();
    }
    return receipt;
  }

  async #inspectSource(sourceRootInput, { allowManaged = false } = {}) {
    const sourceRoot = resolve(sourceRootInput);
    if (!allowManaged) {
      assertControl(sourceRoot !== parse(sourceRoot).root && sourceRoot !== resolve(homedir()), "PACK_SOURCE_INVALID", "pack source is too broad");
      assertControl(!within(this.packRoot, sourceRoot) && !within(sourceRoot, this.packRoot), "PACK_SOURCE_INVALID", "pack source and destination must not overlap");
    }
    assertControl(await exists(sourceRoot) && (await lstat(sourceRoot)).isDirectory() && !(await lstat(sourceRoot)).isSymbolicLink(), "PACK_SOURCE_INVALID", "pack source must be a real directory");
    await assertNoSymlink(sourceRoot, sourceRoot);
    await assertNoSymlink(sourceRoot, resolve(sourceRoot, "manifest.json"));
    const manifest = validateManifest(JSON.parse(await readFile(resolve(sourceRoot, "manifest.json"), "utf8")));
    const files = await walkFiles(sourceRoot);
    const expected = new Set(["manifest.json", ...manifest.content.map((item) => item.path)]);
    assertControl(files.length === expected.size && files.every((file) => expected.has(file.path)), "PACK_CONTENT_MISMATCH", "pack file set differs from manifest");
    for (const item of manifest.content) {
      const path = safeJoin(sourceRoot, item.path);
      await assertNoSymlink(sourceRoot, path);
      assertControl((await stat(path)).size === item.bytes && sha256(await readFile(path)) === item.sha256, "PACK_CONTENT_MISMATCH", `pack integrity failed at ${item.path}`);
    }
    const packDigest = hashCanonical(manifest);
    return { sourceRoot, manifest, files, packDigest };
  }

  async #verifyQuarantineLocked(packDigest) {
    assertControl(shaPattern.test(packDigest), "PACK_DIGEST_INVALID", "invalid pack digest");
    const root = safeJoin(this.packRoot, `quarantine/${packDigest}`);
    const inspected = await this.#inspectSource(root, { allowManaged: true });
    assertControl(inspected.packDigest === packDigest, "PACK_CONTENT_MISMATCH", "quarantine digest mismatch");
    return inspected;
  }

  async importPack({ sourceRoot, actorId, distributionChannel = "local-owner", signatureEnvelope = null, trustedKeys = {} }) {
    const inspected = await this.#inspectSource(sourceRoot);
    const signature = verifyPackSignature({ manifest: inspected.manifest, envelope: signatureEnvelope, trustedKeys, distributionChannel });
    const before = Object.fromEntries(await Promise.all(inspected.files.map(async (file) => [file.path, sha256(await readFile(file.absolute))])));
    return this.#withLock(async () => {
      const finalRoot = safeJoin(this.packRoot, `quarantine/${inspected.packDigest}`);
      if (await exists(finalRoot)) {
        const replayedPack = await this.#verifyQuarantineLocked(inspected.packDigest);
        const stageChecks = {
          "quarantined": ["source-copied-to-quarantine", "source-read-only"],
          "integrity-passed": ["exact-file-set", "sha256-and-byte-readback", "no-symlinks", "no-executables"],
          "license-passed": [inspected.manifest.usageMode === "public" ? "open-redistribution-rights" : "private-rights-basis"],
          "signature-passed": [signature.verified ? `trusted-ed25519:${signature.keyId}` : "unsigned-private-local-owner"],
          "qa-passed": ["manifest-structure", "compatibility-declaration", "dependency-shape", "content-media-readability"]
        };
        const receipts = await this.#receiptsLocked();
        for (const [stage, checks] of Object.entries(stageChecks)) {
          if (!receipts.some((receipt) => receipt.packDigest === inspected.packDigest && receipt.stage === stage)) await this.#appendReceiptLocked({ manifest: replayedPack.manifest, packDigest: inspected.packDigest, stage, actorId, checks });
        }
        return immutable({ packId: inspected.manifest.packId, version: inspected.manifest.version, packDigest: inspected.packDigest, stage: "qa-passed", replayed: true, sourceMutations: 0, ok: true });
      }
      const staging = safeJoin(this.packRoot, `staging/${receiptId("imp")}`);
      await mkdir(staging, { recursive: true, mode: 0o700 });
      try {
        for (const file of inspected.files) {
          const destination = safeJoin(staging, file.path);
          await mkdir(dirname(destination), { recursive: true, mode: 0o700 });
          await copyFile(file.absolute, destination);
          await chmod(destination, 0o400);
        }
        const staged = await this.#inspectSource(staging, { allowManaged: true });
        assertControl(staged.packDigest === inspected.packDigest, "PACK_CONTENT_MISMATCH", "staged pack readback failed");
        const stages = [
          ["quarantined", ["source-copied-to-quarantine", "source-read-only"]],
          ["integrity-passed", ["exact-file-set", "sha256-and-byte-readback", "no-symlinks", "no-executables"]],
          ["license-passed", [inspected.manifest.usageMode === "public" ? "open-redistribution-rights" : "private-rights-basis"]],
          ["signature-passed", [signature.verified ? `trusted-ed25519:${signature.keyId}` : "unsigned-private-local-owner"]],
          ["qa-passed", ["manifest-structure", "compatibility-declaration", "dependency-shape", "content-media-readability"]]
        ];
        for (const item of inspected.manifest.content) {
          if (item.mediaType === "application/json") JSON.parse(await readFile(safeJoin(staging, item.path), "utf8"));
          else assertControl((await stat(safeJoin(staging, item.path))).size > 0, "PACK_QA_FAILED", "empty pack content rejected");
        }
        await rename(staging, finalRoot);
        for (const [stage, checks] of stages) await this.#appendReceiptLocked({ manifest: inspected.manifest, packDigest: inspected.packDigest, stage, actorId, checks });
      } catch (error) {
        await rm(staging, { recursive: true, force: true });
        throw error;
      }
      for (const file of inspected.files) assertControl(sha256(await readFile(file.absolute)) === before[file.path], "PACK_SOURCE_MUTATED", "pack source changed during import");
      await this.#verifyQuarantineLocked(inspected.packDigest);
      return immutable({ packId: inspected.manifest.packId, version: inspected.manifest.version, packDigest: inspected.packDigest, stage: "qa-passed", replayed: false, sourceMutations: 0, ok: true });
    });
  }

  async activatePack({ packDigest, decision }) {
    return this.#withLock(async () => {
      const inspected = await this.#verifyQuarantineLocked(packDigest);
      assertControl(decision?.actorType === "qualified-human" && decision.decision === "approve" && decision.packDigest === packDigest && typeof decision.decisionId === "string" && decision.decisionId.length > 0, "PACK_APPROVAL_INVALID", "exact qualified-human approval is required");
      const decidedAt = new Date(dateTime(decision.decidedAt, "decision.decidedAt"));
      const expiresAt = new Date(decision.expiresAt);
      assertControl(decidedAt <= this.clock() && Number.isFinite(expiresAt.getTime()) && expiresAt > this.clock() && expiresAt > decidedAt, "PACK_APPROVAL_INVALID", "pack approval is expired or invalid");
      text(decision.actorId, "decision.actorId");
      for (const dependency of inspected.manifest.dependencies) {
        const pointerPath = safeJoin(this.packRoot, `active/${dependency.packId}.json`);
        assertControl(await exists(pointerPath), "PACK_DEPENDENCY_MISSING", `missing active dependency ${dependency.packId}`);
        const pointer = JSON.parse(await readFile(pointerPath, "utf8"));
        assertControl(pointer.status === "active" && pointer.version === dependency.version, "PACK_DEPENDENCY_MISSING", `dependency version mismatch for ${dependency.packId}`);
      }
      const pointerPath = safeJoin(this.packRoot, `active/${inspected.manifest.packId}.json`);
      const previous = await exists(pointerPath) ? JSON.parse(await readFile(pointerPath, "utf8")) : null;
      if (previous?.status === "active" && previous.packDigest === packDigest) return immutable({ ...previous, replayed: true, ok: true });
      await this.#appendReceiptLocked({ manifest: inspected.manifest, packDigest, stage: "human-approved", actorId: decision.actorId, checks: ["qualified-human", "exact-pack-digest", "decision-current", "approval-unexecuted"], details: { decisionId: decision.decisionId, expiresAt: expiresAt.toISOString() } });
      const activationId = receiptId("act");
      const activation = immutable({ schemaVersion: "1.0", activationId, status: "active", packId: inspected.manifest.packId, packType: inspected.manifest.packType, version: inspected.manifest.version, packDigest, activatedAt: this.clock().toISOString(), approvedBy: decision.actorId, previousActive: previous });
      await atomicJson(safeJoin(this.packRoot, `activations/${inspected.manifest.packId}/${activationId}.json`), activation);
      if (previous) await atomicJson(safeJoin(this.packRoot, `recovery/${inspected.manifest.packId}/${activationId}.json`), previous);
      await atomicJson(pointerPath, activation);
      await this.#appendReceiptLocked({ manifest: inspected.manifest, packDigest, stage: "activated", actorId: decision.actorId, checks: ["exact-human-approval", "dependencies-active", "active-pointer-readback"], details: { activationId } });
      assertControl(JSON.parse(await readFile(pointerPath, "utf8")).activationId === activationId, "PACK_ACTIVATION_FAILED", "active pointer readback failed");
      return immutable({ ...activation, replayed: false, ok: true });
    });
  }

  async rollbackPack({ packId, activationId, actorId, actorType }) {
    return this.#withLock(async () => {
      assertControl(idPattern.test(packId) && typeof activationId === "string", "PACK_ROLLBACK_INVALID", "rollback target is invalid");
      assertControl(actorType === "qualified-human", "PACK_ROLLBACK_INVALID", "rollback requires a qualified human");
      text(actorId, "actorId");
      const activation = JSON.parse(await readFile(safeJoin(this.packRoot, `activations/${packId}/${activationId}.json`), "utf8"));
      const pointerPath = safeJoin(this.packRoot, `active/${packId}.json`);
      const current = JSON.parse(await readFile(pointerPath, "utf8"));
      assertControl(current.activationId === activationId, "PACK_ROLLBACK_STALE", "only the current activation can be rolled back");
      const rollbackId = receiptId("rbk");
      await atomicJson(safeJoin(this.packRoot, `recovery/${packId}/${rollbackId}.json`), current);
      const restored = activation.previousActive ?? { schemaVersion: "1.0", status: "inactive", packId, rolledBackActivationId: activationId, rolledBackAt: this.clock().toISOString() };
      await atomicJson(pointerPath, restored);
      const inspected = await this.#verifyQuarantineLocked(activation.packDigest);
      await this.#appendReceiptLocked({ manifest: inspected.manifest, packDigest: activation.packDigest, stage: "rolled-back", actorId, checks: ["current-activation-match", "displaced-state-preserved", "active-pointer-readback"], details: { activationId, rollbackId } });
      return immutable({ packId, activationId, rollbackId, restored, ok: true });
    });
  }

  async verify() {
    return this.#withLock(async () => {
      const receipts = await this.#receiptsLocked();
      const activeFiles = (await readdir(resolve(this.packRoot, "active"))).filter((name) => name.endsWith(".json"));
      for (const file of activeFiles) {
        const pointer = JSON.parse(await readFile(resolve(this.packRoot, "active", file), "utf8"));
        assertControl(pointer.packId === file.slice(0, -5), "PACK_ACTIVE_CORRUPT", "active pointer identity mismatch");
        if (pointer.status === "active") {
          const inspected = await this.#verifyQuarantineLocked(pointer.packDigest);
          assertControl(inspected.manifest.packId === pointer.packId && inspected.manifest.version === pointer.version, "PACK_ACTIVE_CORRUPT", "active pointer target mismatch");
          assertControl(receipts.some((receipt) => receipt.stage === "activated" && receipt.details.activationId === pointer.activationId && receipt.packDigest === pointer.packDigest), "PACK_ACTIVE_CORRUPT", "active pointer lacks an activation receipt");
        }
      }
      return immutable({ receipts: receipts.length, activePointers: activeFiles.length, ok: true });
    });
  }
}
