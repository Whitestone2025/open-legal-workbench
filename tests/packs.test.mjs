import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { lstat, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import test from "node:test";
import { installProfile } from "../scripts/olw-profile.mjs";
import { runCli } from "../scripts/olw.mjs";
import { PackManager } from "../runtime/packs/pack-manager.mjs";

const repository = resolve(import.meta.dirname, "..");
const fixtureRoot = resolve(repository, "packs", "synthetic-suite");

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function expectCode(code) {
  return (error) => error?.code === code;
}

async function sandbox() {
  const base = await mkdtemp(resolve(tmpdir(), "olw-packs-"));
  const isolatedRoot = resolve(base, "isolated");
  await installProfile({ root: isolatedRoot, source: repository });
  const manager = new PackManager({ isolatedRoot, clock: () => new Date("2031-02-03T04:05:06.000Z") });
  return { base, isolatedRoot, manager };
}

async function cleanup(base) {
  await rm(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
}

function approval(packDigest, suffix = "001") {
  return { decisionId: `dec_pack${suffix}`, actorId: "lawyer-001", actorType: "qualified-human", decision: "approve", packDigest, decidedAt: "2031-02-03T04:05:06.000Z", expiresAt: "2032-02-03T04:05:06.000Z" };
}

async function createPack(root, { packId = "pak_dynamic-product", version = "1.0.0", usageMode = "private", redistributionAllowed = false, rightsBasis = "owner-authored", content = { fixture: true, version }, dependencies = [] } = {}) {
  const contentRoot = resolve(root, "content");
  await mkdir(contentRoot, { recursive: true });
  const bytes = Buffer.from(`${JSON.stringify(content, null, 2)}\n`);
  await writeFile(resolve(contentRoot, "product.json"), bytes);
  const manifest = {
    schemaVersion: "1.0",
    packId,
    packType: "product",
    name: "Dynamic Synthetic Product",
    version,
    usageMode,
    license: { spdx: usageMode === "public" ? "Apache-2.0" : "LicenseRef-Owner-Authored", redistributionAllowed, rightsBasis, notice: null },
    provenance: { createdAt: "2031-01-01T00:00:00.000Z", authors: ["Synthetic Test Author"], source: "synthetic-test" },
    compatibility: { workbench: ">=0.1.0-rc.3", jurisdictions: ["XX-DEMO"] },
    dependencies,
    content: [{ path: "content/product.json", sha256: sha256(bytes), bytes: bytes.length, mediaType: "application/json", classification: "product-definition" }]
  };
  await writeFile(resolve(root, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
}

test("synthetic suite contains valid manifests for all five pack types", async () => {
  const types = ["firm", "jurisdiction", "practice", "product", "template"];
  for (const type of types) {
    const manifest = JSON.parse(await readFile(resolve(fixtureRoot, type, "manifest.json"), "utf8"));
    assert.equal(manifest.packType, type);
    assert.equal(manifest.usageMode, "private");
    assert.equal(manifest.provenance.source, "independently-authored-synthetic-fixture");
    for (const item of manifest.content) {
      const bytes = await readFile(resolve(fixtureRoot, type, item.path));
      assert.equal(bytes.length, item.bytes);
      assert.equal(sha256(bytes), item.sha256);
    }
  }
});

test("import quarantines and validates all pack types without mutating source", async () => {
  const box = await sandbox();
  try {
    const sourceBefore = sha256(await readFile(resolve(fixtureRoot, "product", "manifest.json")));
    const results = [];
    for (const type of ["firm", "jurisdiction", "practice", "product", "template"]) results.push(await box.manager.importPack({ sourceRoot: resolve(fixtureRoot, type), actorId: "pack-importer" }));
    assert.equal(results.every((result) => result.stage === "qa-passed" && !result.replayed), true);
    assert.equal((await box.manager.verify()).receipts, 25);
    const replay = await box.manager.importPack({ sourceRoot: resolve(fixtureRoot, "product"), actorId: "pack-importer" });
    assert.equal(replay.replayed, true);
    assert.equal((await box.manager.verify()).receipts, 25);
    assert.equal(sha256(await readFile(resolve(fixtureRoot, "product", "manifest.json"))), sourceBefore);
  } finally {
    await cleanup(box.base);
  }
});

test("concurrent identical imports are idempotent and preserve one trust sequence", async () => {
  const box = await sandbox();
  try {
    const results = await Promise.all(Array.from({ length: 12 }, () => box.manager.importPack({ sourceRoot: resolve(fixtureRoot, "firm"), actorId: "pack-importer" })));
    assert.equal(results.filter((result) => !result.replayed).length, 1);
    assert.equal(new Set(results.map((result) => result.packDigest)).size, 1);
    assert.equal((await box.manager.verify()).receipts, 5);
  } finally {
    await cleanup(box.base);
  }
});

test("community or registry import cannot bypass the trusted signature gate", async () => {
  const box = await sandbox();
  try {
    await assert.rejects(box.manager.importPack({ sourceRoot: resolve(fixtureRoot, "firm"), actorId: "pack-importer", distributionChannel: "community" }), expectCode("PACK_SIGNATURE_REQUIRED"));
    assert.equal((await box.manager.verify()).receipts, 0);
  } finally {
    await cleanup(box.base);
  }
});

test("activation requires an exact human decision and active dependencies", async () => {
  const box = await sandbox();
  try {
    const practice = await box.manager.importPack({ sourceRoot: resolve(fixtureRoot, "practice"), actorId: "pack-importer" });
    await assert.rejects(box.manager.activatePack({ packDigest: practice.packDigest, decision: approval(practice.packDigest) }), expectCode("PACK_DEPENDENCY_MISSING"));
    const jurisdiction = await box.manager.importPack({ sourceRoot: resolve(fixtureRoot, "jurisdiction"), actorId: "pack-importer" });
    await assert.rejects(box.manager.activatePack({ packDigest: jurisdiction.packDigest, decision: { ...approval(jurisdiction.packDigest), actorType: "agent" } }), expectCode("PACK_APPROVAL_INVALID"));
    await box.manager.activatePack({ packDigest: jurisdiction.packDigest, decision: approval(jurisdiction.packDigest, "002") });
    const activated = await box.manager.activatePack({ packDigest: practice.packDigest, decision: approval(practice.packDigest, "003") });
    assert.equal(activated.status, "active");
    assert.equal((await box.manager.activatePack({ packDigest: practice.packDigest, decision: approval(practice.packDigest, "004") })).replayed, true);
  } finally {
    await cleanup(box.base);
  }
});

test("the complete synthetic suite activates in dependency order", async () => {
  const box = await sandbox();
  try {
    const imported = {};
    for (const type of ["firm", "jurisdiction", "practice", "product", "template"]) imported[type] = await box.manager.importPack({ sourceRoot: resolve(fixtureRoot, type), actorId: "pack-importer" });
    let suffix = 200;
    for (const type of ["firm", "jurisdiction", "template", "practice", "product"]) await box.manager.activatePack({ packDigest: imported[type].packDigest, decision: approval(imported[type].packDigest, String(suffix += 1)) });
    const verified = await box.manager.verify();
    assert.equal(verified.activePointers, 5);
    assert.equal(verified.receipts, 35);
  } finally {
    await cleanup(box.base);
  }
});

test("activation rollback restores the prior version and preserves displaced state", async () => {
  const box = await sandbox();
  try {
    const oneRoot = resolve(box.base, "pack-v1");
    const twoRoot = resolve(box.base, "pack-v2");
    await mkdir(oneRoot);
    await mkdir(twoRoot);
    await createPack(oneRoot, { version: "1.0.0" });
    await createPack(twoRoot, { version: "2.0.0", content: { fixture: true, version: "2.0.0" } });
    const one = await box.manager.importPack({ sourceRoot: oneRoot, actorId: "pack-importer" });
    const two = await box.manager.importPack({ sourceRoot: twoRoot, actorId: "pack-importer" });
    const activeOne = await box.manager.activatePack({ packDigest: one.packDigest, decision: approval(one.packDigest, "101") });
    const activeTwo = await box.manager.activatePack({ packDigest: two.packDigest, decision: approval(two.packDigest, "102") });
    assert.equal(activeTwo.previousActive.activationId, activeOne.activationId);
    const rollback = await box.manager.rollbackPack({ packId: "pak_dynamic-product", activationId: activeTwo.activationId, actorId: "lawyer-001", actorType: "qualified-human" });
    assert.equal(rollback.restored.activationId, activeOne.activationId);
    assert.equal((await box.manager.verify()).activePointers, 1);
    assert.equal((await lstat(resolve(box.isolatedRoot, "profiles", "open-legal-workbench", "workspace", ".olw", "packs", "recovery", "pak_dynamic-product", rollback.rollbackId + ".json"))).isFile(), true);
  } finally {
    await cleanup(box.base);
  }
});

test("license, traversal, integrity and symlink failures occur before quarantine", async () => {
  const box = await sandbox();
  try {
    const invalid = resolve(box.base, "invalid-pack");
    await mkdir(invalid);
    const manifest = await createPack(invalid, { usageMode: "public", redistributionAllowed: false, rightsBasis: "owner-authored" });
    await assert.rejects(box.manager.importPack({ sourceRoot: invalid, actorId: "pack-importer" }), expectCode("PACK_LICENSE_INVALID"));
    manifest.usageMode = "private";
    manifest.license = { spdx: "LicenseRef-Owner-Authored", redistributionAllowed: false, rightsBasis: "owner-authored", notice: null };
    manifest.content[0].path = "../escape.json";
    await writeFile(resolve(invalid, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
    await assert.rejects(box.manager.importPack({ sourceRoot: invalid, actorId: "pack-importer" }), expectCode("PACK_PATH_INVALID"));
    manifest.content[0].path = "content/product.json";
    manifest.content[0].sha256 = "0".repeat(64);
    await writeFile(resolve(invalid, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
    await assert.rejects(box.manager.importPack({ sourceRoot: invalid, actorId: "pack-importer" }), expectCode("PACK_CONTENT_MISMATCH"));
    const linked = resolve(box.base, "linked-pack");
    await symlink(resolve(fixtureRoot, "firm"), linked, process.platform === "win32" ? "junction" : "dir");
    await assert.rejects(box.manager.importPack({ sourceRoot: linked, actorId: "pack-importer" }), expectCode("PACK_SOURCE_INVALID"));
    assert.equal((await box.manager.verify()).receipts, 0);
  } finally {
    await cleanup(box.base);
  }
});

test("olw init is idempotent and refuses to repurpose a firm workspace", async () => {
  const base = await mkdtemp(resolve(tmpdir(), "olw-init-"));
  try {
    const root = resolve(base, "isolated");
    const args = ["init", "--root", root, "--firm-id", "frm_example001", "--firm-name", "Example Legal Practice", "--jurisdiction", "XX-DEMO"];
    const first = await runCli(args);
    const replay = await runCli(args);
    assert.equal(first.replayed, false);
    assert.equal(replay.replayed, true);
    const imported = await runCli(["import-pack", "--root", root, "--source", resolve(fixtureRoot, "firm"), "--actor-id", "pack-importer"]);
    assert.equal(imported.stage, "qa-passed");
    await assert.rejects(runCli(["init", "--root", root, "--firm-id", "frm_other001", "--firm-name", "Other Practice", "--jurisdiction", "XX-DEMO"]), /different configuration/);
    assert.equal((await new PackManager({ isolatedRoot: root }).verify()).ok, true);
  } finally {
    await cleanup(base);
  }
});
