import { createHash } from "node:crypto";
import { lstat, readFile, realpath } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { assertControl } from "../core/errors.mjs";
import { atomicWriteFile } from "../profile/profile-state.mjs";

export const GOOGLE_OAUTH_CREDENTIALS_RELATIVE_PATH = "profiles/open-legal-workbench/credentials/google-oauth-client.json";

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function inside(parent, child) {
  const base = resolve(parent);
  const target = resolve(child);
  return target === base || target.startsWith(`${base}${sep}`);
}

function validateDesktopOauthJson(bytes) {
  let parsed;
  try {
    parsed = JSON.parse(bytes.toString("utf8"));
  } catch {
    assertControl(false, "INVALID_GOOGLE_OAUTH_JSON", "Google OAuth credentials must be valid JSON");
  }
  const installed = parsed?.installed;
  assertControl(installed && typeof installed === "object" && !Array.isArray(installed), "GOOGLE_DESKTOP_OAUTH_REQUIRED", "Google OAuth credentials must use the Desktop app installed-client format");
  assertControl(typeof installed.client_id === "string" && installed.client_id.endsWith(".apps.googleusercontent.com"), "INVALID_GOOGLE_OAUTH_CLIENT", "Google OAuth client ID is invalid");
  assertControl(typeof installed.client_secret === "string" && installed.client_secret.length >= 8, "INVALID_GOOGLE_OAUTH_CLIENT", "Google OAuth client secret is invalid");
  assertControl(typeof installed.project_id === "string" && installed.project_id.length >= 3, "INVALID_GOOGLE_OAUTH_PROJECT", "Google OAuth project ID is invalid");
  assertControl(installed.auth_uri === "https://accounts.google.com/o/oauth2/auth", "INVALID_GOOGLE_OAUTH_ENDPOINT", "Google OAuth authorization endpoint is not canonical");
  assertControl(installed.token_uri === "https://oauth2.googleapis.com/token", "INVALID_GOOGLE_OAUTH_ENDPOINT", "Google OAuth token endpoint is not canonical");
  assertControl(Array.isArray(installed.redirect_uris) && installed.redirect_uris.some((uri) => /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?\/?$/.test(uri)), "INVALID_GOOGLE_OAUTH_REDIRECT", "Desktop OAuth credentials require a loopback redirect URI");
  assertControl(Object.hasOwn(parsed, "web") === false, "GOOGLE_WEB_OAUTH_FORBIDDEN", "Web OAuth credentials are not accepted; create a Desktop app client");
  return parsed;
}

export function googleOauthCredentialPath(isolatedRoot) {
  return resolve(isolatedRoot, GOOGLE_OAUTH_CREDENTIALS_RELATIVE_PATH);
}

export async function inspectStagedGoogleOauthCredentials(isolatedRoot) {
  const root = resolve(isolatedRoot);
  const path = googleOauthCredentialPath(root);
  const metadata = await lstat(path);
  assertControl(metadata.isFile() && !metadata.isSymbolicLink(), "UNSAFE_GOOGLE_OAUTH_FILE", "staged Google OAuth credentials must be a regular file");
  if (process.platform !== "win32") assertControl((metadata.mode & 0o077) === 0, "UNSAFE_GOOGLE_OAUTH_PERMISSIONS", "staged Google OAuth credentials must not be accessible by group or others");
  const canonicalRoot = await realpath(root);
  const canonicalPath = await realpath(path);
  assertControl(inside(canonicalRoot, canonicalPath), "GOOGLE_OAUTH_OUTSIDE_PROFILE", "staged Google OAuth credentials resolved outside the isolated profile");
  const bytes = await readFile(canonicalPath);
  validateDesktopOauthJson(bytes);
  return Object.freeze({ path: canonicalPath, sha256: sha256(bytes), bytes: bytes.length, ready: true });
}

export async function stageGoogleOauthCredentials({ isolatedRoot, sourcePath }) {
  const root = resolve(isolatedRoot);
  const source = resolve(sourcePath);
  const metadata = await lstat(source);
  assertControl(metadata.isFile() && !metadata.isSymbolicLink(), "UNSAFE_GOOGLE_OAUTH_SOURCE", "Google OAuth source must be a regular file, not a symlink");
  const bytes = await readFile(source);
  validateDesktopOauthJson(bytes);
  const destination = googleOauthCredentialPath(root);
  let replayed = false;
  try {
    const current = await inspectStagedGoogleOauthCredentials(root);
    assertControl(current.sha256 === sha256(bytes), "GOOGLE_OAUTH_REPLACEMENT_REQUIRES_ROTATION", "different Google OAuth credentials are already staged; use the reviewed rotation procedure");
    replayed = true;
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
    await atomicWriteFile(destination, bytes, 0o600);
  }
  const verified = await inspectStagedGoogleOauthCredentials(root);
  return Object.freeze({ destination, credentialSha256: verified.sha256, bytes: verified.bytes, replayed, ready: true });
}
