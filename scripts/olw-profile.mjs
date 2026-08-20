#!/usr/bin/env node

import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { constants, realpathSync } from "node:fs";
import {
  access,
  chmod,
  copyFile,
  lstat,
  mkdir,
  readFile,
  readdir,
  rename,
  rm,
  stat,
  writeFile
} from "node:fs/promises";
import { homedir } from "node:os";
import { basename, dirname, isAbsolute, parse, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const PROFILE_ID = "open-legal-workbench";
const scriptRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));
const installManifestName = ".olw-install.json";

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

async function exists(path) {
  try {
    await access(path, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

function safeRelativePath(path) {
  assert.equal(typeof path, "string");
  assert.ok(path.length > 0, "empty managed path");
  assert.equal(isAbsolute(path), false, `absolute managed path rejected: ${path}`);
  const normalized = path.split("\\").join("/");
  assert.equal(normalized === ".." || normalized.startsWith("../") || normalized.includes("/../"), false, `traversal rejected: ${path}`);
  return normalized;
}

function within(base, path) {
  const absoluteBase = resolve(base);
  const absolutePath = resolve(path);
  return absolutePath === absoluteBase || absolutePath.startsWith(`${absoluteBase}${sep}`);
}

function safeJoin(base, relativePath) {
  const clean = safeRelativePath(relativePath);
  const output = resolve(base, clean);
  assert.ok(within(base, output), `path escapes managed root: ${relativePath}`);
  return output;
}

function validateIsolatedRoot(inputRoot, sourceRoot, { allowInstalledSource = false } = {}) {
  assert.ok(inputRoot, "--root is required");
  const root = resolve(inputRoot);
  assert.notEqual(root, parse(root).root, "filesystem root is not an allowed isolated root");
  assert.notEqual(root, resolve(homedir()), "user home is too broad for an isolated root");
  if (!allowInstalledSource) {
    assert.notEqual(root, resolve(sourceRoot), "source repository cannot be the isolated root");
    assert.equal(within(sourceRoot, root), false, "isolated root cannot be nested in source repository");
    assert.equal(within(root, sourceRoot), false, "source repository cannot be nested in the isolated root");
  }
  return root;
}

async function assertManagedPathHasNoSymlink(base, target) {
  const absoluteBase = resolve(base);
  const absoluteTarget = resolve(target);
  assert.ok(within(absoluteBase, absoluteTarget), "managed path escaped its base");
  const segments = relative(absoluteBase, absoluteTarget).split(sep).filter(Boolean);
  let current = absoluteBase;
  for (const segment of [null, ...segments]) {
    if (segment) current = resolve(current, segment);
    if (!(await exists(current))) return;
    const metadata = await lstat(current);
    assert.equal(metadata.isSymbolicLink(), false, `managed symlink rejected: ${relative(absoluteBase, current) || "."}`);
  }
}

async function readJson(path) {
  return JSON.parse(await readFile(path, "utf8"));
}

async function atomicJson(path, value) {
  await mkdir(dirname(path), { recursive: true });
  const temporary = `${path}.tmp-${process.pid}-${randomUUID()}`;
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
  await rename(temporary, path);
}

async function hashFile(path) {
  return sha256(await readFile(path));
}

async function walkSource(sourceRoot, currentRelative) {
  const absolute = safeJoin(sourceRoot, currentRelative);
  const metadata = await lstat(absolute);
  assert.equal(metadata.isSymbolicLink(), false, `distribution symlink rejected: ${currentRelative}`);
  if (metadata.isFile()) {
    const mode = ["scripts/olw-hermes", "scripts/olw"].includes(currentRelative) ? 0o755 : metadata.mode & 0o777;
    return [{ relativePath: currentRelative, absolute, mode }];
  }
  assert.equal(metadata.isDirectory(), true, `unsupported distribution entry: ${currentRelative}`);
  const output = [];
  const children = await readdir(absolute, { withFileTypes: true });
  for (const child of children.sort((a, b) => a.name.localeCompare(b.name))) {
    output.push(...await walkSource(sourceRoot, `${currentRelative}/${child.name}`));
  }
  return output;
}

export async function collectDistribution(sourceInput = scriptRoot) {
  const sourceRoot = resolve(sourceInput);
  const ownership = await readJson(resolve(sourceRoot, "runtime/profile/state-ownership.json"));
  const declaration = await readJson(resolve(sourceRoot, "runtime/profile/distribution-files.json"));
  assert.equal(declaration.profileId, PROFILE_ID);
  assert.equal(ownership.profileId, PROFILE_ID);
  const entries = [];
  for (const declared of declaration.paths) entries.push(...await walkSource(sourceRoot, safeRelativePath(declared)));
  const byPath = new Map();
  for (const entry of entries) {
    assert.equal(byPath.has(entry.relativePath), false, `duplicate distribution file: ${entry.relativePath}`);
    byPath.set(entry.relativePath, entry);
  }
  const files = {};
  for (const [path, entry] of [...byPath.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    files[path] = { sha256: await hashFile(entry.absolute), mode: entry.mode };
  }
  const digest = sha256(Object.entries(files).map(([path, item]) => `${path}\0${item.sha256}\0${item.mode}`).join("\n"));
  const distributionText = await readFile(resolve(sourceRoot, "distribution.yaml"), "utf8");
  const version = distributionText.match(/^version:\s*([^\s]+)\s*$/m)?.[1];
  assert.ok(version, "distribution version missing");
  return { sourceRoot, ownership, declaration, entries: [...byPath.values()], files, digest, version };
}

async function copyEntries(entries, destinationRoot) {
  for (const entry of entries) {
    const destination = safeJoin(destinationRoot, entry.relativePath);
    await assertManagedPathHasNoSymlink(destinationRoot, destination);
    await mkdir(dirname(destination), { recursive: true });
    await assertManagedPathHasNoSymlink(destinationRoot, dirname(destination));
    await copyFile(entry.absolute, destination);
    await chmod(destination, entry.mode);
  }
}

async function entriesFromInstalled(profileRoot, files) {
  const entries = [];
  for (const [relativePath, expected] of Object.entries(files).sort(([a], [b]) => a.localeCompare(b))) {
    const absolute = safeJoin(profileRoot, relativePath);
    await assertManagedPathHasNoSymlink(profileRoot, absolute);
    const metadata = await lstat(absolute);
    assert.equal(metadata.isSymbolicLink(), false, `installed symlink rejected: ${relativePath}`);
    assert.equal(metadata.isFile(), true, `installed distribution file missing: ${relativePath}`);
    const actualHash = await hashFile(absolute);
    assert.equal(actualHash, expected.sha256, `installed distribution file changed: ${relativePath}`);
    entries.push({ relativePath, absolute, mode: metadata.mode & 0o777 });
  }
  return entries;
}

async function ensureUserState(profileRoot, ownership) {
  for (const relativePath of ownership.userOwnedDirectories) {
    const destination = safeJoin(profileRoot, relativePath);
    await assertManagedPathHasNoSymlink(profileRoot, destination);
    await mkdir(destination, { recursive: true, mode: 0o700 });
    await assertManagedPathHasNoSymlink(profileRoot, destination);
  }
}

function profileRootFor(isolatedRoot) {
  return resolve(isolatedRoot, "profiles", PROFILE_ID);
}

function manifestPath(profileRoot) {
  return resolve(profileRoot, installManifestName);
}

function makeInstallManifest(distribution, previous = {}) {
  return {
    schemaVersion: "1.0",
    profileId: PROFILE_ID,
    installId: previous.installId ?? `ins_${randomUUID().replaceAll("-", "")}`,
    distributionVersion: distribution.version,
    sourceDigest: distribution.digest,
    files: distribution.files,
    userOwnedDirectories: distribution.ownership.userOwnedDirectories,
    userOwnedFiles: distribution.ownership.userOwnedFiles,
    updateCount: previous.updateCount ?? 0,
    lastAction: previous.lastAction ?? "install"
  };
}

export async function inspectProfile({ root: rootInput, source = scriptRoot } = {}) {
  const root = validateIsolatedRoot(rootInput, source, { allowInstalledSource: true });
  const profileRoot = profileRootFor(root);
  const checks = {
    manifestPresent: await exists(manifestPath(profileRoot)),
    rootAuthenticationFallbackAbsent: !(await exists(resolve(root, "auth.json"))),
    distributionIntegrity: false,
    userStatePresent: false,
    launcherExecutable: false
  };
  const errors = [];
  let manifest = null;
  if (checks.manifestPresent) {
    try {
      await assertManagedPathHasNoSymlink(root, profileRoot);
      manifest = await readJson(manifestPath(profileRoot));
      assert.equal(manifest.profileId, PROFILE_ID);
      await entriesFromInstalled(profileRoot, manifest.files);
      checks.distributionIntegrity = true;
      const ownership = await readJson(resolve(profileRoot, "runtime/profile/state-ownership.json"));
      const userChecks = await Promise.all(ownership.userOwnedDirectories.map(async (path) => (await stat(safeJoin(profileRoot, path))).isDirectory()));
      checks.userStatePresent = userChecks.every(Boolean);
      if (process.platform === "win32") {
        checks.launcherExecutable = (await stat(resolve(profileRoot, "scripts/olw-hermes.cmd"))).isFile()
          && (await stat(resolve(profileRoot, "scripts/olw-launch.mjs"))).isFile();
      } else {
        const launcher = await stat(resolve(profileRoot, "scripts/olw-hermes"));
        checks.launcherExecutable = (launcher.mode & 0o111) !== 0;
      }
    } catch (error) {
      errors.push(error.message);
    }
  }
  if (!checks.rootAuthenticationFallbackAbsent) errors.push("root-level authentication fallback is forbidden");
  const ok = Object.values(checks).every(Boolean) && errors.length === 0;
  return { schemaVersion: "1.0", command: "doctor", profileId: PROFILE_ID, checks, errors, manifest: manifest ? { installId: manifest.installId, distributionVersion: manifest.distributionVersion, sourceDigest: manifest.sourceDigest, updateCount: manifest.updateCount } : null, ok };
}

export async function installProfile({ root: rootInput, source = scriptRoot } = {}) {
  const distribution = await collectDistribution(source);
  const root = validateIsolatedRoot(rootInput, distribution.sourceRoot);
  const profileRoot = profileRootFor(root);
  if (await exists(root)) assert.equal((await lstat(root)).isSymbolicLink(), false, "isolated root symlink rejected");
  await mkdir(resolve(root, "profiles"), { recursive: true, mode: 0o700 });
  await assertManagedPathHasNoSymlink(root, resolve(root, "profiles"));
  if (await exists(profileRoot)) {
    const contents = await readdir(profileRoot);
    assert.equal(contents.length, 0, "target profile already contains state; use update or choose another root");
  }
  await mkdir(profileRoot, { recursive: true, mode: 0o700 });
  await ensureUserState(profileRoot, distribution.ownership);
  await copyEntries(distribution.entries, profileRoot);
  const manifest = makeInstallManifest(distribution);
  await atomicJson(manifestPath(profileRoot), manifest);
  const doctor = await inspectProfile({ root, source: distribution.sourceRoot });
  assert.equal(doctor.ok, true, doctor.errors.join("; "));
  return { schemaVersion: "1.0", command: "install", profileId: PROFILE_ID, distributionVersion: distribution.version, sourceDigest: distribution.digest, filesInstalled: Object.keys(distribution.files).length, userDirectoriesCreated: distribution.ownership.userOwnedDirectories.length, installId: manifest.installId, doctor: doctor.ok, ok: true };
}

async function uniqueBackupId(root, prefix, digest) {
  const stamp = new Date().toISOString().replace(/[-:.TZ]/g, "");
  const base = `${prefix}-${stamp}-${digest.slice(0, 12)}`;
  let candidate = base;
  let index = 1;
  while (await exists(resolve(root, "backups", candidate))) candidate = `${base}-${index++}`;
  return candidate;
}

async function createBackup(root, profileRoot, manifest, reason) {
  const backupId = await uniqueBackupId(root, reason, manifest.sourceDigest);
  const backupRoot = resolve(root, "backups", backupId);
  const snapshotRoot = resolve(backupRoot, "profile");
  await assertManagedPathHasNoSymlink(root, backupRoot);
  const entries = await entriesFromInstalled(profileRoot, manifest.files);
  await copyEntries(entries, snapshotRoot);
  await atomicJson(resolve(backupRoot, "backup.json"), {
    schemaVersion: "1.0",
    backupId,
    profileId: PROFILE_ID,
    reason,
    manifest,
    distributionFileCount: entries.length
  });
  return backupId;
}

async function removeStaleFiles(profileRoot, currentFiles, nextFiles) {
  const stale = Object.keys(currentFiles).filter((path) => !Object.hasOwn(nextFiles, path));
  for (const relativePath of stale) {
    const absolute = safeJoin(profileRoot, relativePath);
    assert.ok(within(profileRoot, absolute));
    await assertManagedPathHasNoSymlink(profileRoot, absolute);
    await rm(absolute, { force: true });
  }
  return stale;
}

export async function updateProfile({ root: rootInput, source = scriptRoot } = {}) {
  const distribution = await collectDistribution(source);
  const root = validateIsolatedRoot(rootInput, distribution.sourceRoot);
  const profileRoot = profileRootFor(root);
  // A newer distribution may add user-owned directories. Creating those
  // empty directories is a safe, idempotent migration and must happen before
  // the pre-update doctor evaluates the new ownership declaration.
  await ensureUserState(profileRoot, distribution.ownership);
  const doctorBefore = await inspectProfile({ root, source: distribution.sourceRoot });
  assert.equal(doctorBefore.ok, true, `pre-update doctor failed: ${doctorBefore.errors.join("; ")}`);
  const current = await readJson(manifestPath(profileRoot));
  if (current.sourceDigest === distribution.digest) {
    return { schemaVersion: "1.0", command: "update", profileId: PROFILE_ID, changed: false, backupId: null, sourceDigest: current.sourceDigest, filesInstalled: 0, staleFilesRemoved: 0, doctor: true, ok: true };
  }
  const backupId = await createBackup(root, profileRoot, current, "update");
  const stale = await removeStaleFiles(profileRoot, current.files, distribution.files);
  await copyEntries(distribution.entries, profileRoot);
  const next = makeInstallManifest(distribution, {
    installId: current.installId,
    updateCount: current.updateCount + 1,
    lastAction: "update"
  });
  await atomicJson(manifestPath(profileRoot), next);
  const doctorAfter = await inspectProfile({ root, source: distribution.sourceRoot });
  assert.equal(doctorAfter.ok, true, `post-update doctor failed: ${doctorAfter.errors.join("; ")}`);
  return { schemaVersion: "1.0", command: "update", profileId: PROFILE_ID, changed: true, backupId, sourceDigest: distribution.digest, filesInstalled: Object.keys(distribution.files).length, staleFilesRemoved: stale.length, doctor: true, ok: true };
}

function validateBackupId(value) {
  assert.match(value ?? "", /^[A-Za-z0-9._-]+$/, "invalid backup id");
  return value;
}

export async function rollbackProfile({ root: rootInput, backup: backupInput, source = scriptRoot } = {}) {
  const root = validateIsolatedRoot(rootInput, source);
  const profileRoot = profileRootFor(root);
  const doctorBefore = await inspectProfile({ root, source });
  assert.equal(doctorBefore.ok, true, `pre-rollback doctor failed: ${doctorBefore.errors.join("; ")}`);
  const current = await readJson(manifestPath(profileRoot));
  const backupId = validateBackupId(backupInput);
  const backupRoot = resolve(root, "backups", backupId);
  assert.ok(within(resolve(root, "backups"), backupRoot));
  await assertManagedPathHasNoSymlink(root, backupRoot);
  const receipt = await readJson(resolve(backupRoot, "backup.json"));
  assert.equal(receipt.profileId, PROFILE_ID);
  assert.equal(receipt.backupId, backupId);
  const safetyBackupId = await createBackup(root, profileRoot, current, "pre-rollback");
  const stale = await removeStaleFiles(profileRoot, current.files, receipt.manifest.files);
  const snapshotEntries = await entriesFromInstalled(resolve(backupRoot, "profile"), receipt.manifest.files);
  await copyEntries(snapshotEntries, profileRoot);
  const restored = {
    ...receipt.manifest,
    updateCount: current.updateCount + 1,
    lastAction: "rollback",
    rollbackFrom: current.sourceDigest,
    rollbackBackupId: backupId,
    rollbackSafetyBackupId: safetyBackupId
  };
  await atomicJson(manifestPath(profileRoot), restored);
  const doctorAfter = await inspectProfile({ root, source });
  assert.equal(doctorAfter.ok, true, `post-rollback doctor failed: ${doctorAfter.errors.join("; ")}`);
  return { schemaVersion: "1.0", command: "rollback", profileId: PROFILE_ID, restoredBackupId: backupId, safetyBackupId, restoredSourceDigest: restored.sourceDigest, staleFilesRemoved: stale.length, doctor: true, ok: true };
}

function parseArguments(argv) {
  const [command, ...rest] = argv;
  const options = { command };
  for (let index = 0; index < rest.length; index += 1) {
    const token = rest[index];
    assert.match(token, /^--(?:root|source|backup)$/, `unknown option: ${token}`);
    const key = token.slice(2);
    const value = rest[index + 1];
    assert.ok(value && !value.startsWith("--"), `missing value for ${token}`);
    options[key] = value;
    index += 1;
  }
  return options;
}

export async function runCli(argv = process.argv.slice(2)) {
  const options = parseArguments(argv);
  if (options.command === "install") return installProfile(options);
  if (options.command === "doctor") return inspectProfile(options);
  if (options.command === "update") return updateProfile(options);
  if (options.command === "rollback") return rollbackProfile(options);
  throw new Error("usage: olw-profile.mjs <install|doctor|update|rollback> --root <isolated-root> [--source <repository>] [--backup <backup-id>]");
}

const invokedPath = process.argv[1] ? realpathSync(process.argv[1]) : "";
if (invokedPath && invokedPath === realpathSync(fileURLToPath(import.meta.url))) {
  try {
    const result = await runCli();
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    if (!result.ok) process.exitCode = 1;
  } catch (error) {
    process.stderr.write(`${JSON.stringify({ schemaVersion: "1.0", command: process.argv[2] ?? null, error: error.message, ok: false }, null, 2)}\n`);
    process.exitCode = 1;
  }
}
