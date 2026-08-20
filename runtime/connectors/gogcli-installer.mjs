import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { chmod, lstat, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, resolve } from "node:path";
import { assertControl } from "../core/errors.mjs";
import { pathWithin } from "../core/path-safety.mjs";
import { atomicWriteFile } from "../profile/profile-state.mjs";
import { assertPinnedRelease, verifyReleaseAsset } from "./gogcli-toolchain.mjs";

const execFileAsync = promisify(execFile);
const MAX_ASSET_BYTES = 128 * 1024 * 1024;

export function gogcliPlatformKey(platform = process.platform, arch = process.arch) {
  const os = { darwin: "darwin", linux: "linux", win32: "windows" }[platform];
  const cpu = { x64: "amd64", arm64: "arm64" }[arch];
  assertControl(os && cpu, "UNSUPPORTED_GOGCLI_PLATFORM", `unsupported gogcli platform: ${platform}-${arch}`);
  return `${os}-${cpu}`;
}

export function gogcliReleaseUrl(release, asset) {
  assertPinnedRelease(release);
  const declared = release.releaseAssets?.[gogcliPlatformKeyFromAsset(asset)];
  assertControl(asset && declared?.name === asset.name && declared?.sha256 === asset.sha256, "INVALID_GOGCLI_ASSET", "gogcli asset is not declared by the pinned release");
  return `https://github.com/openclaw/gogcli/releases/download/v${release.version}/${asset.name}`;
}

function gogcliPlatformKeyFromAsset(asset) {
  return Object.entries({
    "darwin-amd64": "darwin_amd64",
    "darwin-arm64": "darwin_arm64",
    "linux-amd64": "linux_amd64",
    "linux-arm64": "linux_arm64",
    "windows-amd64": "windows_amd64",
    "windows-arm64": "windows_arm64"
  }).find(([, marker]) => asset?.name?.includes(marker))?.[0];
}

export async function downloadPinnedAsset(url, destination) {
  const parsed = new URL(url);
  assertControl(parsed.protocol === "https:" && parsed.hostname === "github.com", "UNTRUSTED_GOGCLI_DOWNLOAD", "gogcli download must start at the pinned GitHub repository");
  const response = await fetch(parsed, { redirect: "follow", signal: AbortSignal.timeout(120_000) });
  assertControl(response.ok, "GOGCLI_DOWNLOAD_FAILED", `gogcli download failed with HTTP ${response.status}`);
  const finalHost = new URL(response.url).hostname;
  assertControl(finalHost === "github.com" || finalHost.endsWith(".githubusercontent.com"), "UNTRUSTED_GOGCLI_REDIRECT", "gogcli download redirected outside GitHub infrastructure");
  const declaredLength = Number(response.headers.get("content-length") ?? 0);
  assertControl(!declaredLength || declaredLength <= MAX_ASSET_BYTES, "GOGCLI_ASSET_TOO_LARGE", "gogcli asset exceeds the size limit");
  const bytes = Buffer.from(await response.arrayBuffer());
  assertControl(bytes.length > 0 && bytes.length <= MAX_ASSET_BYTES, "GOGCLI_ASSET_TOO_LARGE", "gogcli asset is empty or exceeds the size limit");
  await writeFile(destination, bytes, { flag: "wx", mode: 0o600 });
  return Object.freeze({ bytes: bytes.length });
}

function safeArchiveEntry(entry) {
  const raw = entry.trim().replaceAll("\\", "/");
  if (raw === "." || raw === "./") return null;
  const normalized = raw.replace(/^\.\//, "").replace(/\/+$/, "");
  assertControl(normalized && !normalized.startsWith("/") && !/^[A-Za-z]:\//.test(normalized), "UNSAFE_GOGCLI_ARCHIVE", "gogcli archive contains an absolute path");
  assertControl(normalized.split("/").every((part) => part && part !== "." && part !== ".."), "UNSAFE_GOGCLI_ARCHIVE", "gogcli archive contains traversal");
  return normalized;
}

export async function extractPinnedGogcli(archivePath, destination, platformKey) {
  const listed = await execFileAsync("tar", ["-tf", archivePath], { encoding: "utf8", maxBuffer: 1024 * 1024 });
  const candidates = selectGogcliArchiveExecutable(listed.stdout, platformKey);
  const executableEntry = candidates[0];
  await mkdir(destination, { recursive: true, mode: 0o700 });
  await execFileAsync("tar", ["-xf", archivePath, "-C", destination], { maxBuffer: 1024 * 1024 });
  const extracted = resolve(destination, executableEntry);
  const metadata = await lstat(extracted);
  assertControl(metadata.isFile() && !metadata.isSymbolicLink(), "UNSAFE_GOGCLI_EXECUTABLE", "extracted gogcli executable is not a regular file");
  const canonicalRoot = await realpath(destination);
  const canonicalExecutable = await realpath(extracted);
  assertControl(pathWithin(canonicalRoot, canonicalExecutable) && canonicalExecutable !== canonicalRoot, "UNSAFE_GOGCLI_EXECUTABLE", "gogcli executable resolved outside the extraction root");
  return canonicalExecutable;
}

export function selectGogcliArchiveExecutable(listing, platformKey) {
  const entries = String(listing).split(/\r?\n/).filter(Boolean).map(safeArchiveEntry).filter(Boolean);
  const executableName = platformKey.startsWith("windows-") ? "gog.exe" : "gog";
  const candidates = entries.filter((entry) => basename(entry) === executableName);
  assertControl(candidates.length === 1, "INVALID_GOGCLI_ARCHIVE", "gogcli archive must contain exactly one platform executable");
  return Object.freeze(candidates);
}

export async function inspectGogcliBinary(binaryPath) {
  const result = await execFileAsync(binaryPath, ["--json", "version"], { encoding: "utf8", timeout: 15_000, maxBuffer: 128 * 1024 });
  const parsed = JSON.parse(result.stdout);
  return Object.freeze({ version: String(parsed.version ?? "").replace(/^v/, ""), commit: String(parsed.commit ?? "") });
}

async function assertSafeInstallTarget(root, target) {
  const canonicalRoot = await realpath(root);
  const bin = resolve(root, "bin");
  try {
    const binMetadata = await lstat(bin);
    assertControl(binMetadata.isDirectory() && !binMetadata.isSymbolicLink(), "UNSAFE_GOGCLI_BIN_DIRECTORY", "gogcli bin path must be a real directory inside the isolated root");
    const canonicalBin = await realpath(bin);
    assertControl(pathWithin(canonicalRoot, canonicalBin) && canonicalBin !== canonicalRoot, "UNSAFE_GOGCLI_BIN_DIRECTORY", "gogcli bin directory resolved outside the isolated root");
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }
  try {
    const targetMetadata = await lstat(target);
    assertControl(targetMetadata.isFile() && !targetMetadata.isSymbolicLink(), "UNSAFE_GOGCLI_TARGET", "gogcli target must be a regular file, never a symlink");
    const canonicalTarget = await realpath(target);
    assertControl(pathWithin(canonicalRoot, canonicalTarget) && canonicalTarget !== canonicalRoot, "UNSAFE_GOGCLI_TARGET", "gogcli target resolved outside the isolated root");
    return true;
  } catch (error) {
    if (error?.code === "ENOENT") return false;
    throw error;
  }
}

export async function installPinnedGogcli({
  isolatedRoot,
  release,
  platform = process.platform,
  arch = process.arch,
  download = downloadPinnedAsset,
  extract = extractPinnedGogcli,
  inspect = inspectGogcliBinary
}) {
  assertPinnedRelease(release);
  const root = resolve(isolatedRoot);
  const platformKey = gogcliPlatformKey(platform, arch);
  const asset = release.releaseAssets[platformKey];
  assertControl(asset, "MISSING_GOGCLI_RELEASE_ASSET", `no pinned gogcli asset for ${platformKey}`);
  const executableName = platformKey.startsWith("windows-") ? "gog.exe" : "gog";
  const target = resolve(root, "bin", executableName);
  const targetExists = await assertSafeInstallTarget(root, target);

  try {
    if (!targetExists) throw Object.assign(new Error("gogcli is not installed"), { code: "ENOENT" });
    const current = await inspect(target);
    if (current.version === release.version && /^[a-f0-9]{7,40}$/.test(current.commit) && release.tagCommit.startsWith(current.commit)) {
      return Object.freeze({ platformKey, version: current.version, commit: current.commit, target, downloaded: false, replaced: false, replayed: true, ok: true });
    }
  } catch (error) {
    if (error?.code !== "ENOENT" && error?.code !== "EACCES") {
      // A malformed or wrong binary is replaced only after the pinned asset verifies.
    }
  }

  const temporary = await mkdtemp(resolve(tmpdir(), "olw-gogcli-install-"));
  try {
    const archive = resolve(temporary, asset.name);
    await download(gogcliReleaseUrl(release, asset), archive, asset);
    const verified = await verifyReleaseAsset(archive, asset);
    const extracted = await extract(archive, resolve(temporary, "extract"), platformKey);
    const bytes = await readFile(extracted);
    assertControl(bytes.length > 0, "EMPTY_GOGCLI_EXECUTABLE", "gogcli executable is empty");
    await mkdir(resolve(root, "bin"), { recursive: true, mode: 0o700 });
    await assertSafeInstallTarget(root, target);
    let replaced = false;
    try {
      await lstat(target);
      replaced = true;
    } catch (error) {
      if (error?.code !== "ENOENT") throw error;
    }
    await atomicWriteFile(target, bytes, platformKey.startsWith("windows-") ? 0o600 : 0o700);
    if (!platformKey.startsWith("windows-")) await chmod(target, 0o700);
    const installed = await inspect(target);
    assertControl(installed.version === release.version, "GOGCLI_VERSION_MISMATCH", "installed gogcli version differs from the pinned release");
    assertControl(/^[a-f0-9]{7,40}$/.test(installed.commit) && release.tagCommit.startsWith(installed.commit), "GOGCLI_COMMIT_MISMATCH", "installed gogcli commit differs from the pinned release");
    return Object.freeze({ platformKey, version: installed.version, commit: installed.commit, target, archiveSha256: verified.sha256, downloaded: true, replaced, replayed: false, ok: true });
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}
