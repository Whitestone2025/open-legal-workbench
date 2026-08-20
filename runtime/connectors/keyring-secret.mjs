import { randomBytes } from "node:crypto";
import { chmod, lstat, readFile, realpath } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { assertControl } from "../core/errors.mjs";
import { pathWithin } from "../core/path-safety.mjs";
import { atomicWriteFile } from "../profile/profile-state.mjs";

export const GOOGLE_KEYRING_PASSWORD_ENV = "OLW_GOG_KEYRING_PASSWORD";
export const GOOGLE_KEYRING_SECRET_RELATIVE_PATH = "profiles/open-legal-workbench/state/secrets/google-keyring-password";

function secretPath(isolatedRoot) {
  return resolve(isolatedRoot, GOOGLE_KEYRING_SECRET_RELATIVE_PATH);
}

async function readExistingSecret(path, isolatedRoot) {
  const metadata = await lstat(path);
  assertControl(metadata.isFile() && !metadata.isSymbolicLink(), "UNSAFE_KEYRING_SECRET", "Google keyring secret must be a regular file");
  if (process.platform !== "win32") {
    assertControl((metadata.mode & 0o077) === 0, "UNSAFE_KEYRING_SECRET_PERMISSIONS", "Google keyring secret must not be accessible by group or others");
  }
  const canonical = await realpath(path);
  const root = await realpath(resolve(isolatedRoot));
  assertControl(pathWithin(root, canonical) && canonical !== root, "KEYRING_SECRET_OUTSIDE_PROFILE", "Google keyring secret resolved outside the isolated profile");
  const value = (await readFile(path, "utf8")).trim();
  assertControl(value.length >= 32, "INVALID_KEYRING_SECRET", "Google keyring secret is empty or too short");
  return value;
}

export async function ensureGoogleKeyringSecret(isolatedRoot) {
  const root = resolve(isolatedRoot);
  const path = secretPath(root);
  try {
    const value = await readExistingSecret(path, root);
    return Object.freeze({ path, value, created: false, ready: true });
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }

  const value = randomBytes(32).toString("base64url");
  await atomicWriteFile(path, `${value}\n`, 0o600);
  if (process.platform !== "win32") await chmod(dirname(path), 0o700);
  const verified = await readExistingSecret(path, root);
  assertControl(verified === value, "KEYRING_SECRET_WRITE_MISMATCH", "Google keyring secret failed readback");
  return Object.freeze({ path, value, created: true, ready: true });
}

export async function googleKeyringParentEnvironment(isolatedRoot, parentEnv = process.env, passwordEnv = GOOGLE_KEYRING_PASSWORD_ENV) {
  const secret = await ensureGoogleKeyringSecret(isolatedRoot);
  return Object.freeze({ ...parentEnv, [passwordEnv]: secret.value });
}
