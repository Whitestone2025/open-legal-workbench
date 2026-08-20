import { createHash } from "node:crypto";
import { readFile, realpath } from "node:fs/promises";
import { resolve } from "node:path";
import { spawn } from "node:child_process";
import { assertControl } from "../core/errors.mjs";
import { pathWithin } from "../core/path-safety.mjs";
import { isolatedProcessEnvironment } from "../hermes/environment-policy.mjs";

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

export async function verifyReleaseAsset(path, asset) {
  assertControl(asset && /^[a-f0-9]{64}$/.test(asset.sha256), "INVALID_RELEASE_PIN", "release asset requires an exact sha256");
  const bytes = await readFile(path);
  assertControl(sha256(bytes) === asset.sha256, "GOGCLI_CHECKSUM_MISMATCH", "gogcli release asset checksum mismatch");
  return Object.freeze({ path: await realpath(path), bytes: bytes.length, sha256: asset.sha256, verified: true });
}

export function assertPinnedRelease(release) {
  assertControl(release?.dependency === "github.com/openclaw/gogcli", "INVALID_GOGCLI_SOURCE", "gogcli source is not pinned to upstream");
  assertControl(/^\d+\.\d+\.\d+$/.test(release.version), "INVALID_GOGCLI_VERSION", "gogcli version must be exact");
  assertControl(/^[a-f0-9]{40}$/.test(release.tagCommit), "INVALID_GOGCLI_COMMIT", "gogcli tag commit must be exact");
  assertControl(release.vendored === false, "VENDORED_CONNECTOR_FORBIDDEN", "gogcli must remain an external dependency");
  for (const [platform, asset] of Object.entries(release.releaseAssets ?? {})) {
    assertControl(asset.name.includes(release.version), "INVALID_RELEASE_ASSET", `${platform} asset is not version pinned`);
    assertControl(/^[a-f0-9]{64}$/.test(asset.sha256), "INVALID_RELEASE_PIN", `${platform} asset checksum is invalid`);
  }
  return true;
}

export function isolatedGogEnvironment({ isolatedRoot, gogHome, keyringPasswordEnv }, parentEnv = process.env) {
  const root = resolve(isolatedRoot);
  const home = resolve(gogHome);
  assertControl(pathWithin(root, home) && home !== root, "GOG_HOME_OUTSIDE_PROFILE", "GOG_HOME must be inside the isolated profile root");
  assertControl(parentEnv[keyringPasswordEnv], "MISSING_KEYRING_PASSWORD", "encrypted file keyring password environment is required");
  return isolatedProcessEnvironment(parentEnv, {
    GOG_HOME: home,
    GOG_CONFIG_DIR: home,
    GOG_KEYRING_BACKEND: "file",
    GOG_KEYRING_PASSWORD: parentEnv[keyringPasswordEnv],
    GOG_ACCOUNT: "",
    GOG_ENABLE_COMMANDS_EXACT: ""
  });
}

export function spawnJson(binaryPath, args, env) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(binaryPath, args, { env, shell: false, stdio: ["ignore", "pipe", "pipe"] });
    const stdout = [];
    const stderr = [];
    child.stdout.on("data", (chunk) => stdout.push(chunk));
    child.stderr.on("data", (chunk) => stderr.push(chunk));
    child.once("error", reject);
    child.once("close", (code) => {
      const output = Buffer.concat(stdout).toString("utf8");
      if (code !== 0) {
        const error = new Error(`gogcli exited ${code}: ${Buffer.concat(stderr).toString("utf8").trim()}`);
        error.code = "GOGCLI_EXECUTION_FAILED";
        reject(error);
        return;
      }
      try {
        resolvePromise(JSON.parse(output));
      } catch {
        const error = new Error("gogcli did not return JSON");
        error.code = "GOGCLI_INVALID_JSON";
        reject(error);
      }
    });
  });
}

export async function inspectGogcliBinding({ binaryPath, isolatedRoot, config, parentEnv = process.env, invoke = spawnJson }) {
  const path = resolve(binaryPath);
  const env = isolatedGogEnvironment({ isolatedRoot, gogHome: config.gogHome, keyringPasswordEnv: config.keyring.passwordEnv }, parentEnv);
  const listed = await invoke(path, ["auth", "list", "--json", "--no-input"], env);
  const accounts = Array.isArray(listed?.accounts) ? listed.accounts : [];
  const matches = accounts.filter((item) => item?.email === config.account);
  assertControl(matches.length === 1, "GOOGLE_ACCOUNT_NOT_AUTHORIZED", "configured Google account is not authorized exactly once in the isolated keyring");
  const runner = createGogcliRunner({ binaryPath: path, isolatedRoot, config, parentEnv, invoke });
  const principal = await runner(["--account", config.account, "--readonly", "--gmail-no-send", "--no-input", "--json", "people", "me"]);
  assertControl(principal?.email === config.account, "GOOGLE_ACCOUNT_MISMATCH", "Google principal readback differs from the configured account");
  const driveRoot = await runner(["--account", config.account, "--readonly", "--gmail-no-send", "--no-input", "--json", "drive", "get", config.driveRootId]);
  assertControl(driveRoot?.id === config.driveRootId, "DRIVE_ROOT_MISMATCH", "Google Drive root readback differs from the configured root");
  return Object.freeze({ account: principal.email, driveRootId: driveRoot.id, isolatedAccounts: accounts.length, authorized: true, readbackVerified: true, ok: true });
}

export function createGogcliRunner({ binaryPath, isolatedRoot, config, parentEnv = process.env, invoke = spawnJson }) {
  const path = resolve(binaryPath);
  const env = isolatedGogEnvironment({ isolatedRoot, gogHome: config.gogHome, keyringPasswordEnv: config.keyring.passwordEnv }, parentEnv);
  return async (args) => {
    assertControl(Array.isArray(args) && args.every((item) => typeof item === "string" && item.length > 0), "INVALID_GOGCLI_ARGUMENTS", "gogcli arguments must be a non-empty string array");
    for (const required of ["--account", "--gmail-no-send", "--no-input", "--json"]) assertControl(args.includes(required), "MISSING_GOGCLI_GUARD", `${required} is required`);
    assertControl(args[args.indexOf("--account") + 1] === config.account, "GOOGLE_ACCOUNT_MISMATCH", "gogcli account argument differs from binding");
    const forbidden = new Set(["auth", "login", "logout", "send", "admin", "api", "groups", "backup", "update"]);
    assertControl(args.every((item) => !forbidden.has(item)), "FORBIDDEN_GOGCLI_COMMAND", "gogcli command is outside the connector surface");
    return invoke(path, args, env);
  };
}

export async function doctorGogcli({ release, runner, account }) {
  assertPinnedRelease(release);
  assertControl(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(account ?? ""), "INVALID_GOOGLE_ACCOUNT", "doctor requires the configured account");
  const result = await runner(["--account", account, "--readonly", "--gmail-no-send", "--no-input", "--json", "version"]);
  const observed = String(result.version ?? "").replace(/^v/, "");
  assertControl(observed === release.version, "GOGCLI_VERSION_MISMATCH", "installed gogcli version differs from the pinned release");
  return Object.freeze({ version: observed, tagCommit: release.tagCommit, ok: true });
}
