import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { access, cp, lstat, mkdir, readFile, realpath, rename, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { parse, resolve, sep } from "node:path";
import { hermesModelEnvironment, loadModelSlots } from "./model-slots.mjs";
import { isolatedProcessEnvironment } from "./environment-policy.mjs";

export const DESKTOP_APP_NAME = "Open Legal Workbench";
export const DESKTOP_BUNDLE_ID = "org.openlegalworkbench.hermes";
export const DESKTOP_TECHNICAL_NAME = "Hermes";

function inside(base, candidate) {
  const a = resolve(base);
  const b = resolve(candidate);
  return b === a || b.startsWith(`${a}${sep}`);
}

function assertIsolatedRoot(rootInput) {
  const root = resolve(rootInput);
  assert.notEqual(root, parse(root).root, "filesystem root is not an isolated root");
  assert.notEqual(root, resolve(homedir()), "home directory is not an isolated root");
  return root;
}

async function exists(path) {
  try { await access(path); return true; } catch { return false; }
}

async function hashFile(path) {
  return createHash("sha256").update(await readFile(path)).digest("hex");
}

function run(command, args) {
  const result = spawnSync(command, args, { encoding: "utf8" });
  assert.equal(result.status, 0, `${command} failed: ${result.stderr || result.stdout}`);
  return result.stdout.trim();
}

export function desktopPaths(rootInput) {
  const root = assertIsolatedRoot(rootInput);
  const profileRoot = resolve(root, "profiles", "open-legal-workbench");
  return {
    root,
    profileRoot,
    workspace: resolve(profileRoot, "workspace"),
    app: resolve(root, "desktop", `${DESKTOP_APP_NAME}.app`),
    userData: resolve(root, "desktop", "user-data"),
    activeProfile: resolve(root, "desktop", "user-data", "active-profile.json"),
    receipt: resolve(root, "desktop", "desktop-install.json")
  };
}

export async function pinDesktopProfile(paths) {
  await mkdir(paths.userData, { recursive: true, mode: 0o700 });
  const temporary = `${paths.activeProfile}.tmp-${process.pid}`;
  await writeFile(temporary, `${JSON.stringify({ profile: "open-legal-workbench" }, null, 2)}\n`, { mode: 0o600 });
  await rename(temporary, paths.activeProfile);
}

async function activeProfilePinned(paths) {
  try {
    const value = JSON.parse(await readFile(paths.activeProfile, "utf8"));
    return value?.profile === "open-legal-workbench";
  } catch {
    return false;
  }
}

export async function desktopEnvironment({ root, hermesSource }) {
  const paths = desktopPaths(root);
  const source = resolve(hermesSource);
  assert.equal(await exists(resolve(paths.profileRoot, ".olw-install.json")), true, "Open Legal Workbench profile is not installed");
  assert.equal(await exists(resolve(source, "hermes_cli")), true, "Hermes source root is invalid");
  const models = hermesModelEnvironment(await loadModelSlots(paths.profileRoot));
  return {
    ...models,
    HERMES_HOME: paths.profileRoot,
    HOME: resolve(paths.profileRoot, "home"),
    HERMES_DESKTOP_USER_DATA_DIR: paths.userData,
    HERMES_DESKTOP_HERMES_ROOT: source,
    HERMES_DESKTOP_CWD: paths.workspace,
    HERMES_DESKTOP_APP_NAME: DESKTOP_APP_NAME,
    HERMES_DESKTOP_SKIP_QUIT_CONFIRM: "1"
  };
}

export async function doctorUpstreamDesktop({ root, appSource, hermesSource }) {
  const paths = desktopPaths(root);
  const sourceApp = await realpath(resolve(appSource));
  const checks = {
    profileInstalled: await exists(resolve(paths.profileRoot, ".olw-install.json")),
    officialAppPresent: await exists(resolve(sourceApp, "Contents", "Info.plist")),
    officialPayloadPresent: await exists(resolve(sourceApp, "Contents", "Resources", "app.asar")),
    officialExecutablePresent: await exists(resolve(sourceApp, "Contents", "MacOS", "Hermes")),
    userDataIsolated: inside(paths.root, paths.userData),
    modelSlotsConfigured: Boolean((await loadModelSlots(paths.profileRoot)).slots.primary),
    hermesSourcePinned: await exists(resolve(hermesSource, "hermes_cli")),
    sourceOutsideIsolatedState: !inside(paths.root, sourceApp)
    ,activeProfilePinned: await activeProfilePinned(paths)
  };
  return { schemaVersion: "1.0", mode: "upstream-mounted", app: sourceApp, profileRoot: paths.profileRoot, userData: paths.userData, checks, ok: Object.values(checks).every(Boolean) };
}

export async function launchUpstreamDesktop({ root, appSource, hermesSource }) {
  await pinDesktopProfile(desktopPaths(root));
  const doctor = await doctorUpstreamDesktop({ root, appSource, hermesSource });
  assert.equal(doctor.ok, true, `upstream desktop doctor failed: ${JSON.stringify(doctor.checks)}`);
  const environment = await desktopEnvironment({ root, hermesSource });
  await mkdir(doctor.userData, { recursive: true, mode: 0o700 });
  const executable = resolve(doctor.app, "Contents", "MacOS", "Hermes");
  const child = spawn(executable, [], { detached: true, stdio: "ignore", env: isolatedProcessEnvironment(process.env, environment) });
  child.unref();
  return { schemaVersion: "1.0", mode: "upstream-mounted", app: doctor.app, pid: child.pid, userData: doctor.userData, profileRoot: doctor.profileRoot, ok: true };
}

export async function installDesktop({ root, appSource, hermesSource }) {
  assert.equal(process.platform, "darwin", "desktop bundle installation currently requires macOS");
  const paths = desktopPaths(root);
  const sourceApp = await realpath(resolve(appSource));
  assert.equal((await lstat(sourceApp)).isSymbolicLink(), false, "source app symlink is forbidden");
  assert.equal(await exists(resolve(sourceApp, "Contents", "Info.plist")), true, "source app has no Info.plist");
  assert.equal(inside(paths.root, sourceApp), false, "source app cannot be inside the isolated root");
  await desktopEnvironment({ root, hermesSource });
  assert.equal(await exists(paths.app), false, "desktop app already exists; remove it through a recoverable upgrade workflow");
  await mkdir(resolve(paths.root, "desktop"), { recursive: true, mode: 0o700 });
  await mkdir(paths.userData, { recursive: true, mode: 0o700 });
  await pinDesktopProfile(paths);
  await cp(sourceApp, paths.app, { recursive: true, verbatimSymlinks: true });
  const plist = resolve(paths.app, "Contents", "Info.plist");
  run("plutil", ["-replace", "CFBundleDisplayName", "-string", DESKTOP_APP_NAME, plist]);
  // Electron resolves helper app names from CFBundleName. Keep the upstream
  // technical name while using a distinct display name and bundle identity.
  run("plutil", ["-replace", "CFBundleIdentifier", "-string", DESKTOP_BUNDLE_ID, plist]);
  run("plutil", ["-replace", "CFBundleURLTypes.0.CFBundleURLName", "-string", "Open Legal Workbench Protocol", plist]);
  run("plutil", ["-replace", "CFBundleURLTypes.0.CFBundleURLSchemes.0", "-string", "open-legal-workbench", plist]);
  const legacyScheme = spawnSync("plutil", ["-remove", "CFBundleURLTypes.0.CFBundleURLSchemes.1", plist]);
  assert.ok([0, 1].includes(legacyScheme.status), "unable to normalize desktop URL scheme");
  run("codesign", ["--force", "--deep", "--sign", "-", paths.app]);
  const asar = resolve(paths.app, "Contents", "Resources", "app.asar");
  const sourceAsar = resolve(sourceApp, "Contents", "Resources", "app.asar");
  const receipt = {
    schemaVersion: "1.0",
    appName: DESKTOP_APP_NAME,
    bundleId: DESKTOP_BUNDLE_ID,
    sourceApp,
    sourceAsarSha256: await hashFile(sourceAsar),
    installedAsarSha256: await hashFile(asar),
    hermesSource: resolve(hermesSource),
    profileRoot: paths.profileRoot,
    userData: paths.userData
  };
  assert.equal(receipt.sourceAsarSha256, receipt.installedAsarSha256, "Hermes application payload changed during branding");
  await writeFile(paths.receipt, `${JSON.stringify(receipt, null, 2)}\n`, { mode: 0o600, flag: "wx" });
  return { ...receipt, app: paths.app, ok: true };
}

export async function doctorDesktop({ root, hermesSource }) {
  const paths = desktopPaths(root);
  const receipt = JSON.parse(await readFile(paths.receipt, "utf8"));
  const plist = resolve(paths.app, "Contents", "Info.plist");
  // Check for auth.json in wrong location (root of profile instead of profiles/open-legal-workbench/)
  const wrongAuthLocation = resolve(paths.root, "auth.json");
  const correctAuthLocation = resolve(paths.profileRoot, "auth.json");
  const wrongAuthExists = await exists(wrongAuthLocation);
  const correctAuthExists = await exists(correctAuthLocation);
  
  const checks = {
    profileInstalled: await exists(resolve(paths.profileRoot, ".olw-install.json")),
    appPresent: await exists(paths.app),
    userDataIsolated: inside(paths.root, paths.userData),
    appName: run("plutil", ["-extract", "CFBundleDisplayName", "raw", plist]) === DESKTOP_APP_NAME,
    technicalNamePreserved: run("plutil", ["-extract", "CFBundleName", "raw", plist]) === DESKTOP_TECHNICAL_NAME,
    bundleId: run("plutil", ["-extract", "CFBundleIdentifier", "raw", plist]) === DESKTOP_BUNDLE_ID,
    payloadPreserved: await hashFile(resolve(paths.app, "Contents", "Resources", "app.asar")) === receipt.sourceAsarSha256,
    modelSlotsConfigured: Boolean((await loadModelSlots(paths.profileRoot)).slots.primary),
    codeSignatureValid: spawnSync("codesign", ["--verify", "--deep", "--strict", paths.app]).status === 0,
    hermesSourcePinned: receipt.hermesSource === resolve(hermesSource),
    activeProfilePinned: await activeProfilePinned(paths),
    authJsonLocation: !wrongAuthExists || correctAuthExists
  };
  return { schemaVersion: "1.0", app: paths.app, checks, ok: Object.values(checks).every(Boolean) };
}

export async function launchDesktop({ root, hermesSource }) {
  await pinDesktopProfile(desktopPaths(root));
  const doctor = await doctorDesktop({ root, hermesSource });
  assert.equal(doctor.ok, true, `desktop doctor failed: ${JSON.stringify(doctor.checks)}`);
  const paths = desktopPaths(root);
  const environment = await desktopEnvironment({ root, hermesSource });
  const executable = resolve(paths.app, "Contents", "MacOS", "Hermes");
  const child = spawn(executable, [], { detached: true, stdio: "ignore", env: isolatedProcessEnvironment(process.env, environment) });
  child.unref();
  return { schemaVersion: "1.0", app: paths.app, pid: child.pid, userData: paths.userData, profileRoot: paths.profileRoot, ok: true };
}
