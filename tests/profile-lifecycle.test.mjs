import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { cp, mkdtemp, mkdir, readFile, realpath, rm, stat, symlink, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  collectDistribution,
  inspectProfile,
  installProfile,
  rollbackProfile,
  updateProfile
} from "../scripts/olw-profile.mjs";
import { configureModelSlots } from "../runtime/hermes/model-slots.mjs";

const sourceRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));

function hash(value) {
  return createHash("sha256").update(value).digest("hex");
}

async function makeSandbox() {
  const base = await mkdtemp(resolve(tmpdir(), "olw-profile-"));
  const isolatedRoot = resolve(base, "isolated");
  const neighbor = resolve(isolatedRoot, "profiles", "neighbor-profile", "sentinel.txt");
  await mkdir(resolve(neighbor, ".."), { recursive: true });
  await writeFile(neighbor, "neighbor-state-must-not-change\n");
  return { base, isolatedRoot, neighbor, neighborHash: hash(await readFile(neighbor)) };
}

async function cleanup(base) {
  await rm(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
}

test("distribution declaration is complete, neutral and deterministic", async () => {
  const first = await collectDistribution(sourceRoot);
  const second = await collectDistribution(sourceRoot);
  const declaration = JSON.parse(await readFile(resolve(sourceRoot, "runtime/profile/distribution-files.json"), "utf8"));
  const yaml = await readFile(resolve(sourceRoot, "distribution.yaml"), "utf8");
  const yamlOwned = yaml.split("distribution_owned:\n")[1].match(/^  - (.+)$/gm).map((line) => line.slice(4));
  const config = await readFile(resolve(sourceRoot, "config.yaml"), "utf8");
  assert.equal(first.version, "0.1.0-rc.7");
  assert.equal(first.digest, second.digest);
  assert.deepEqual(first.files, second.files);
  assert.ok(Object.keys(first.files).length > 20);
  assert.ok(Object.hasOwn(first.files, "SOUL.md"));
  assert.ok(Object.hasOwn(first.files, "scripts/olw-hermes"));
  assert.ok(Object.hasOwn(first.files, "scripts/olw-hermes.cmd"));
  assert.ok(Object.hasOwn(first.files, "scripts/olw-launch.mjs"));
  assert.ok(Object.hasOwn(first.files, "scripts/olw"));
  assert.ok(Object.hasOwn(first.files, "scripts/olw.cmd"));
  assert.ok(Object.hasOwn(first.files, "scripts/olw.mjs"));
  assert.equal(first.files["scripts/olw-hermes"].mode, 0o755);
  assert.equal(first.files["scripts/olw"].mode, 0o755);
  assert.ok(first.ownership.userOwnedDirectories.includes("workspace"));
  assert.ok(first.ownership.userOwnedFiles.includes("auth.json"));
  assert.deepEqual(new Set(yamlOwned), new Set(declaration.paths));
  assert.match(config, /cron:\n  enabled: false/);
  assert.match(config, /plugins:\n  enabled: \[\]/);
  assert.match(config, /mcp_servers: \{\}/);
});

test("installed Hermes runtime accepts the distribution inside an ephemeral home", async (context) => {
  const available = spawnSync("hermes", ["--version"], { encoding: "utf8" });
  if (available.status !== 0) {
    context.skip("Hermes executable is not available");
    return;
  }
  const base = await mkdtemp(resolve(tmpdir(), "olw-native-hermes-"));
  try {
    const temporaryHome = resolve(base, "home");
    const temporaryHermesHome = resolve(base, "hermes-home");
    await mkdir(temporaryHome, { recursive: true });
    await mkdir(temporaryHermesHome, { recursive: true });
    const env = { ...process.env, HOME: temporaryHome, HERMES_HOME: temporaryHermesHome };
    const installed = spawnSync("hermes", ["profile", "install", sourceRoot, "--yes"], {
      encoding: "utf8",
      env,
      timeout: 30000
    });
    assert.equal(installed.status, 0, `${installed.stdout}\n${installed.stderr}`);
    const info = spawnSync("hermes", ["profile", "info", "open-legal-workbench"], {
      encoding: "utf8",
      env,
      timeout: 30000
    });
    assert.equal(info.status, 0, `${info.stdout}\n${info.stderr}`);
    assert.match(info.stdout, /open-legal-workbench/);
    assert.match(info.stdout, /0\.1\.0-rc\.7/);
    assert.equal(info.stdout.includes(resolve(homedir(), ".hermes", "profiles")), false, "ephemeral install must not target the real profile root");
  } finally {
    await cleanup(base);
  }
});

test("profile CLI executes through a symlinked source path", async () => {
  const sandbox = await makeSandbox();
  try {
    const sourceLink = resolve(sandbox.base, "source-link");
    await symlink(sourceRoot, sourceLink, process.platform === "win32" ? "junction" : "dir");
    const invoked = spawnSync(process.execPath, [resolve(sourceLink, "scripts/olw-profile.mjs"), "install", "--root", sandbox.isolatedRoot], { encoding: "utf8", timeout: 30000 });
    assert.equal(invoked.status, 0, invoked.stderr || invoked.stdout);
    const result = JSON.parse(invoked.stdout);
    assert.equal(result.ok, true);
    assert.equal(result.filesInstalled > 0, true);
    assert.equal(hash(await readFile(sandbox.neighbor)), sandbox.neighborHash);
  } finally {
    await cleanup(sandbox.base);
  }
});

test("install and doctor create one isolated profile without changing its neighbor", async () => {
  const sandbox = await makeSandbox();
  try {
    const result = await installProfile({ root: sandbox.isolatedRoot, source: sourceRoot });
    assert.equal(result.ok, true);
    assert.equal(result.doctor, true);
    const profileRoot = resolve(sandbox.isolatedRoot, "profiles", "open-legal-workbench");
    const manifest = JSON.parse(await readFile(resolve(profileRoot, ".olw-install.json"), "utf8"));
    assert.equal(manifest.sourceDigest, result.sourceDigest);
    assert.equal((await stat(resolve(profileRoot, "workspace"))).isDirectory(), true);
    assert.equal((await stat(resolve(profileRoot, "browser"))).isDirectory(), true);
    if (process.platform === "win32") {
      assert.equal((await stat(resolve(profileRoot, "scripts/olw-hermes.cmd"))).isFile(), true);
    } else {
      assert.equal((await stat(resolve(profileRoot, "scripts/olw-hermes"))).mode & 0o111, 0o111);
    }
    assert.equal(hash(await readFile(sandbox.neighbor)), sandbox.neighborHash);
    const doctor = await inspectProfile({ root: sandbox.isolatedRoot, source: sourceRoot });
    assert.equal(doctor.ok, true, JSON.stringify(doctor.errors));
    assert.equal(doctor.checks.rootAuthenticationFallbackAbsent, true);
  } finally {
    await cleanup(sandbox.base);
  }
});

test("lawyer CLI runs from the installed profile without treating itself as a nested source", async () => {
  const sandbox = await makeSandbox();
  try {
    await installProfile({ root: sandbox.isolatedRoot, source: sourceRoot });
    const profileRoot = resolve(sandbox.isolatedRoot, "profiles", "open-legal-workbench");
    const cli = process.platform === "win32" ? resolve(profileRoot, "scripts/olw.cmd") : resolve(profileRoot, "scripts/olw");
    const args = ["init", "--root", sandbox.isolatedRoot, "--firm-id", "frm_installed01", "--firm-name", "Installed Synthetic Firm", "--jurisdiction", "XX-DEMO"];
    const invoked = process.platform === "win32"
      ? spawnSync("cmd.exe", ["/d", "/s", "/c", cli, ...args], { encoding: "utf8", timeout: 30000 })
      : spawnSync(cli, args, { encoding: "utf8", timeout: 30000 });
    assert.equal(invoked.status, 0, invoked.stderr || invoked.stdout);
    const result = JSON.parse(invoked.stdout);
    assert.equal(result.ok, true);
    assert.equal(result.firmId, "frm_installed01");
    assert.equal(hash(await readFile(sandbox.neighbor)), sandbox.neighborHash);
  } finally {
    await cleanup(sandbox.base);
  }
});

test("cross-platform launcher encapsulates both Hermes home and subprocess home", async () => {
  const sandbox = await makeSandbox();
  try {
    await installProfile({ root: sandbox.isolatedRoot, source: sourceRoot });
    const profileRoot = resolve(sandbox.isolatedRoot, "profiles", "open-legal-workbench");
    await configureModelSlots(profileRoot, {
      schemaVersion: "1.0",
      slots: Object.fromEntries(["primary", "research", "review", "fast", "vision", "goal_judge"].map((id) => [id, { provider: "fixture-provider", model: `fixture-${id}` }]))
    });
    const fakeHermes = resolve(sandbox.base, "fake-hermes.mjs");
    await writeFile(fakeHermes, "process.stdout.write([process.env.HERMES_HOME, process.env.HOME, process.env.OLW_PRIMARY_PROVIDER, process.env.OLW_PRIMARY_MODEL, process.argv[2]].join('\\n') + '\\n');\n");
    const launched = spawnSync(process.execPath, [resolve(profileRoot, "scripts/olw-launch.mjs"), fakeHermes, "probe"], {
      encoding: "utf8",
      env: { ...process.env, HERMES_EXECUTABLE: process.execPath }
    });
    assert.equal(launched.status, 0, launched.stderr);
    const output = launched.stdout.trim().split(/\r?\n/);
    assert.equal(await realpath(output[0]), await realpath(profileRoot));
    assert.equal(await realpath(output[1]), await realpath(resolve(profileRoot, "home")));
    assert.deepEqual(output.slice(2), ["fixture-provider", "fixture-primary", "probe"]);
    assert.equal(hash(await readFile(sandbox.neighbor)), sandbox.neighborHash);
  } finally {
    await cleanup(sandbox.base);
  }
});

test("unchanged update is idempotent and creates no backup", async () => {
  const sandbox = await makeSandbox();
  try {
    await installProfile({ root: sandbox.isolatedRoot, source: sourceRoot });
    const result = await updateProfile({ root: sandbox.isolatedRoot, source: sourceRoot });
    assert.equal(result.ok, true);
    assert.equal(result.changed, false);
    assert.equal(result.backupId, null);
    assert.equal(hash(await readFile(sandbox.neighbor)), sandbox.neighborHash);
  } finally {
    await cleanup(sandbox.base);
  }
});

test("update and rollback change only distribution files and preserve user state", async () => {
  const sandbox = await makeSandbox();
  try {
    const installed = await installProfile({ root: sandbox.isolatedRoot, source: sourceRoot });
    const profileRoot = resolve(sandbox.isolatedRoot, "profiles", "open-legal-workbench");
    const userDocument = resolve(profileRoot, "workspace", "matter-note.txt");
    const userAuthentication = resolve(profileRoot, "auth.json");
    const userCredential = resolve(profileRoot, "credentials", "oauth-local.json");
    await writeFile(userDocument, "synthetic user-owned note\n");
    await writeFile(userAuthentication, "synthetic-auth-placeholder\n", { mode: 0o600 });
    await writeFile(userCredential, "synthetic-private-placeholder\n", { mode: 0o600 });

    const mutableSource = resolve(sandbox.base, "source-v2");
    await cp(sourceRoot, mutableSource, {
      recursive: true,
      filter: (path) => {
        const relativePath = path.slice(sourceRoot.length).replaceAll("\\", "/");
        return relativePath !== "/.git" && !relativePath.startsWith("/.git/")
          && relativePath !== "/node_modules" && !relativePath.startsWith("/node_modules/");
      }
    });
    await mkdir(resolve(mutableSource, "release"), { recursive: true });
    await writeFile(resolve(mutableSource, "release/marker.txt"), "development-update\n");
    const declarationPath = resolve(mutableSource, "runtime/profile/distribution-files.json");
    const declaration = JSON.parse(await readFile(declarationPath, "utf8"));
    declaration.paths.push("release/marker.txt");
    await writeFile(declarationPath, `${JSON.stringify(declaration, null, 2)}\n`);
    const distributionPath = resolve(mutableSource, "distribution.yaml");
    const distributionText = await readFile(distributionPath, "utf8");
    await writeFile(distributionPath, distributionText.replace("version: 0.1.0-rc.5", "version: 0.1.1-rc.1"));
    const soulPath = resolve(mutableSource, "SOUL.md");
    await writeFile(soulPath, `${await readFile(soulPath, "utf8")}\nDevelopment update marker.\n`);
    const ownershipPath = resolve(mutableSource, "runtime/profile/state-ownership.json");
    const ownership = JSON.parse(await readFile(ownershipPath, "utf8"));
    ownership.userOwnedDirectories.push("future-user-state");
    await writeFile(ownershipPath, `${JSON.stringify(ownership, null, 2)}\n`);

    const updated = await updateProfile({ root: sandbox.isolatedRoot, source: mutableSource });
    assert.equal(updated.changed, true);
    assert.ok(updated.backupId);
    assert.equal(await readFile(userDocument, "utf8"), "synthetic user-owned note\n");
    assert.equal(await readFile(userAuthentication, "utf8"), "synthetic-auth-placeholder\n");
    assert.equal(await readFile(userCredential, "utf8"), "synthetic-private-placeholder\n");
    assert.equal(await readFile(resolve(profileRoot, "release/marker.txt"), "utf8"), "development-update\n");
    assert.equal((await stat(resolve(profileRoot, "future-user-state"))).isDirectory(), true);
    assert.notEqual(updated.sourceDigest, installed.sourceDigest);
    assert.equal(hash(await readFile(sandbox.neighbor)), sandbox.neighborHash);

    const rolledBack = await rollbackProfile({ root: sandbox.isolatedRoot, source: sourceRoot, backup: updated.backupId });
    assert.equal(rolledBack.ok, true);
    assert.equal(rolledBack.restoredSourceDigest, installed.sourceDigest);
    assert.equal(await readFile(userDocument, "utf8"), "synthetic user-owned note\n");
    assert.equal(await readFile(userAuthentication, "utf8"), "synthetic-auth-placeholder\n");
    assert.equal(await readFile(userCredential, "utf8"), "synthetic-private-placeholder\n");
    await assert.rejects(readFile(resolve(profileRoot, "release/marker.txt"), "utf8"), /ENOENT/);
    assert.equal(hash(await readFile(sandbox.neighbor)), sandbox.neighborHash);
    assert.equal((await inspectProfile({ root: sandbox.isolatedRoot, source: sourceRoot })).ok, true);
  } finally {
    await cleanup(sandbox.base);
  }
});

test("doctor detects distribution tampering and update refuses to cover it", async () => {
  const sandbox = await makeSandbox();
  try {
    await installProfile({ root: sandbox.isolatedRoot, source: sourceRoot });
    const soul = resolve(sandbox.isolatedRoot, "profiles", "open-legal-workbench", "SOUL.md");
    await writeFile(soul, "tampered\n");
    const doctor = await inspectProfile({ root: sandbox.isolatedRoot, source: sourceRoot });
    assert.equal(doctor.ok, false);
    assert.equal(doctor.checks.distributionIntegrity, false);
    await assert.rejects(updateProfile({ root: sandbox.isolatedRoot, source: sourceRoot }), /pre-update doctor failed/);
    assert.equal(hash(await readFile(sandbox.neighbor)), sandbox.neighborHash);
  } finally {
    await cleanup(sandbox.base);
  }
});

test("managed symlink escape is rejected without touching the outside target", async () => {
  const sandbox = await makeSandbox();
  try {
    await installProfile({ root: sandbox.isolatedRoot, source: sourceRoot });
    const profileRoot = resolve(sandbox.isolatedRoot, "profiles", "open-legal-workbench");
    const outside = resolve(sandbox.base, "outside");
    const outsideSentinel = resolve(outside, "sentinel.txt");
    await mkdir(outside, { recursive: true });
    await writeFile(outsideSentinel, "outside-must-remain-unchanged\n");
    await rm(resolve(profileRoot, "runtime"), { recursive: true });
    await symlink(outside, resolve(profileRoot, "runtime"), process.platform === "win32" ? "junction" : "dir");
    const doctor = await inspectProfile({ root: sandbox.isolatedRoot, source: sourceRoot });
    assert.equal(doctor.ok, false);
    assert.match(doctor.errors.join("\n"), /managed symlink rejected/);
    await assert.rejects(updateProfile({ root: sandbox.isolatedRoot, source: sourceRoot }), /pre-update doctor failed/);
    assert.equal(await readFile(outsideSentinel, "utf8"), "outside-must-remain-unchanged\n");
    assert.equal(hash(await readFile(sandbox.neighbor)), sandbox.neighborHash);
  } finally {
    await cleanup(sandbox.base);
  }
});
