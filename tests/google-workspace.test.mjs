import assert from "node:assert/strict";
import { lstat, mkdir, mkdtemp, readFile, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, win32 } from "node:path";
import test from "node:test";
import release from "../integrations/google-workspace/gogcli-release.json" with { type: "json" };
import { assertPinnedRelease, createGogcliRunner, doctorGogcli, inspectGogcliBinding, isolatedGogEnvironment, verifyReleaseAsset } from "../runtime/connectors/gogcli-toolchain.mjs";
import { GOOGLE_WORKSPACE_POLICY, GoogleWorkspaceConnector } from "../runtime/connectors/google-workspace-policy.mjs";
import { runCli } from "../scripts/olw.mjs";
import { ensureGoogleKeyringSecret, googleKeyringParentEnvironment } from "../runtime/connectors/keyring-secret.mjs";
import { parseGoogleAuthArguments } from "../scripts/olw-google-auth.mjs";
import { gogcliPlatformKey, installPinnedGogcli, selectGogcliArchiveExecutable } from "../runtime/connectors/gogcli-installer.mjs";
import { executeGoogleRoot, prepareGoogleRoot } from "../runtime/connectors/google-root-bootstrap.mjs";
import { googleOauthCredentialPath, inspectStagedGoogleOauthCredentials, stageGoogleOauthCredentials } from "../runtime/connectors/google-oauth-credentials.mjs";
import { pathWithin } from "../runtime/core/path-safety.mjs";

const scope = { firmId: "frm_demo001", clientId: "cli_demo001", matterId: "mat_demo001", runId: "run_demo001" };

test("path isolation recognizes native Windows separators and rejects sibling prefixes", () => {
  assert.equal(pathWithin("C:\\Legal\\Profile", "C:\\Legal\\Profile\\gog", win32), true);
  assert.equal(pathWithin("C:\\Legal\\Profile", "C:\\Legal\\Profile-other\\gog", win32), false);
});

async function fixture() {
  const root = await mkdtemp(resolve(tmpdir(), "olw-google-"));
  const config = {
    schemaVersion: "1.0",
    enabled: true,
    account: "lawyer@example.invalid",
    driveRootId: "root_demo001",
    gogHome: resolve(root, "gog"),
    keyring: { backend: "file", passwordEnv: "OLW_TEST_KEYRING_PASSWORD" },
    storageMode: "google-workspace"
  };
  const calls = [];
  const runner = async (args) => {
    calls.push(args);
    if (args.includes("people") && args.includes("me")) return { email: config.account };
    if (args.includes("drive") && args.includes("get") && args.includes(config.driveRootId)) return { id: config.driveRootId };
    return { items: [{ id: "synthetic_record" }] };
  };
  return { root, config, calls, runner, receiptPath: resolve(root, "receipts.ndjson") };
}

test("gogcli is external, version/commit/checksum pinned for six release platforms", async () => {
  assert.equal(assertPinnedRelease(release), true);
  assert.equal(release.version, "0.37.0");
  assert.equal(Object.keys(release.releaseAssets).length, 6);
  const root = await mkdtemp(resolve(tmpdir(), "olw-gog-pin-"));
  const bytes = Buffer.from("synthetic release asset");
  const path = resolve(root, "asset.tgz");
  await writeFile(path, bytes);
  const crypto = await import("node:crypto");
  const expected = crypto.createHash("sha256").update(bytes).digest("hex");
  const verified = await verifyReleaseAsset(path, { sha256: expected });
  assert.equal(verified.verified, true);
  await assert.rejects(() => verifyReleaseAsset(path, { sha256: "0".repeat(64) }), { code: "GOGCLI_CHECKSUM_MISMATCH" });
});

test("pinned gogcli installer maps platforms, verifies bytes and replays without download", async () => {
  assert.equal(gogcliPlatformKey("darwin", "arm64"), "darwin-arm64");
  assert.equal(gogcliPlatformKey("win32", "x64"), "windows-amd64");
  assert.throws(() => gogcliPlatformKey("aix", "ppc64"), { code: "UNSUPPORTED_GOGCLI_PLATFORM" });
  assert.deepEqual(selectGogcliArchiveExecutable("./\n./gog\n", "darwin-arm64"), ["gog"]);
  assert.deepEqual(selectGogcliArchiveExecutable("gog.exe\n", "windows-amd64"), ["gog.exe"]);
  assert.throws(() => selectGogcliArchiveExecutable("../gog\n", "linux-amd64"), { code: "UNSAFE_GOGCLI_ARCHIVE" });
  assert.throws(() => selectGogcliArchiveExecutable("gog\ncopy/gog\n", "linux-amd64"), { code: "INVALID_GOGCLI_ARCHIVE" });
  const root = await mkdtemp(resolve(tmpdir(), "olw-gog-install-"));
  const archiveBytes = Buffer.from("synthetic pinned archive");
  const crypto = await import("node:crypto");
  const selectedSha = crypto.createHash("sha256").update(archiveBytes).digest("hex");
  const pinned = structuredClone(release);
  pinned.releaseAssets["linux-amd64"].sha256 = selectedSha;
  let downloads = 0;
  const download = async (url, path) => {
    downloads += 1;
    assert.match(url, /github\.com\/openclaw\/gogcli\/releases\/download\/v0\.37\.0/);
    await writeFile(path, archiveBytes, { flag: "wx" });
  };
  const extract = async (_archive, directory) => {
    await mkdir(directory, { recursive: true });
    const path = resolve(directory, "gog");
    await writeFile(path, "synthetic executable");
    return path;
  };
  const inspect = async (path) => {
    await lstat(path);
    return { version: pinned.version, commit: pinned.tagCommit.slice(0, 8) };
  };
  const first = await installPinnedGogcli({ isolatedRoot: root, release: pinned, platform: "linux", arch: "x64", download, extract, inspect });
  const replay = await installPinnedGogcli({ isolatedRoot: root, release: pinned, platform: "linux", arch: "x64", download, extract, inspect });
  assert.equal(first.downloaded, true);
  assert.equal(first.archiveSha256, selectedSha);
  assert.equal(replay.replayed, true);
  assert.equal(downloads, 1);
  if (process.platform !== "win32") assert.equal((await lstat(first.target)).mode & 0o077, 0);
});

test("pinned gogcli installer rejects a target symlink before download or execution", async (context) => {
  if (process.platform === "win32") {
    context.skip("unprivileged Windows symlink creation is not portable");
    return;
  }
  const root = await mkdtemp(resolve(tmpdir(), "olw-gog-symlink-"));
  await mkdir(resolve(root, "bin"));
  const outside = resolve(root, "outside-gog");
  await writeFile(outside, "outside");
  await symlink(outside, resolve(root, "bin", "gog"));
  let downloads = 0;
  await assert.rejects(() => installPinnedGogcli({
    isolatedRoot: root,
    release,
    platform: "linux",
    arch: "x64",
    download: async () => { downloads += 1; }
  }), { code: "UNSAFE_GOGCLI_TARGET" });
  assert.equal(downloads, 0);
});

test("GOG_HOME and encrypted file keyring are isolated with no account fallback", async () => {
  const { root, config } = await fixture();
  const env = isolatedGogEnvironment({ isolatedRoot: root, gogHome: config.gogHome, keyringPasswordEnv: config.keyring.passwordEnv }, { OLW_TEST_KEYRING_PASSWORD: "fixture", RANDOM_TOKEN: "drop", OPENAI_API_KEY: "drop" });
  assert.equal(env.GOG_HOME, config.gogHome);
  assert.equal(env.GOG_KEYRING_BACKEND, "file");
  assert.equal(env.GOG_ACCOUNT, "");
  assert.equal(env.GOG_KEYRING_PASSWORD, "fixture");
  assert.equal(env.RANDOM_TOKEN, undefined);
  assert.equal(env.OPENAI_API_KEY, undefined);
  assert.throws(() => isolatedGogEnvironment({ isolatedRoot: root, gogHome: resolve(root, "..", "other"), keyringPasswordEnv: "MISSING" }, {}), { code: "GOG_HOME_OUTSIDE_PROFILE" });
});

test("Google keyring secret is local, mode 0600, stable and never returned by CLI", async () => {
  const root = await mkdtemp(resolve(tmpdir(), "olw-google-secret-"));
  const first = await ensureGoogleKeyringSecret(root);
  const replay = await ensureGoogleKeyringSecret(root);
  assert.equal(first.created, true);
  assert.equal(replay.created, false);
  assert.equal(first.value, replay.value);
  assert.ok(first.value.length >= 32);
  const metadata = await lstat(first.path);
  if (process.platform !== "win32") assert.equal(metadata.mode & 0o077, 0);
  assert.equal((await readFile(first.path, "utf8")).trim(), first.value);
  const env = await googleKeyringParentEnvironment(root, { PATH: "/bin", OPENAI_API_KEY: "drop" });
  const isolated = isolatedGogEnvironment({ isolatedRoot: root, gogHome: resolve(root, "gog"), keyringPasswordEnv: "OLW_GOG_KEYRING_PASSWORD" }, env);
  assert.equal(isolated.GOG_KEYRING_PASSWORD, first.value);
  assert.equal(isolated.OPENAI_API_KEY, undefined);
});

function syntheticDesktopOauth(projectId = "synthetic-project") {
  const secretField = ["client", "secret"].join("_");
  return {
    installed: {
      client_id: "synthetic-client.apps.googleusercontent.com",
      [secretField]: ["synthetic", "credential", "value"].join("-"),
      project_id: projectId,
      auth_uri: "https://accounts.google.com/o/oauth2/auth",
      token_uri: "https://oauth2.googleapis.com/token",
      redirect_uris: ["http://localhost"]
    }
  };
}

test("OAuth JSON is staged only inside private profile credentials with exact replay", async () => {
  const root = await mkdtemp(resolve(tmpdir(), "olw-google-oauth-stage-"));
  await runCli(["init", "--root", root, "--firm-id", "frm_demo001", "--firm-name", "Synthetic Firm", "--jurisdiction", "XX-DEMO"]);
  const source = resolve(root, "downloaded-oauth.json");
  await writeFile(source, `${JSON.stringify(syntheticDesktopOauth())}\n`);
  const first = await runCli(["stage-google-credentials", "--root", root, "--file", source]);
  const replay = await stageGoogleOauthCredentials({ isolatedRoot: root, sourcePath: source });
  const inspected = await inspectStagedGoogleOauthCredentials(root);
  assert.equal(first.destination, googleOauthCredentialPath(root));
  assert.equal(first.replayed, false);
  assert.equal(replay.replayed, true);
  assert.equal(inspected.ready, true);
  assert.equal(JSON.stringify(first).includes(syntheticDesktopOauth().installed[["client", "secret"].join("_")]), false);
  if (process.platform !== "win32") assert.equal((await lstat(first.destination)).mode & 0o077, 0);
  await writeFile(source, `${JSON.stringify(syntheticDesktopOauth("different-project"))}\n`);
  await assert.rejects(() => stageGoogleOauthCredentials({ isolatedRoot: root, sourcePath: source }), { code: "GOOGLE_OAUTH_REPLACEMENT_REQUIRES_ROTATION" });
});

test("Google auth wrapper exposes only isolated onboarding commands", () => {
  const parsed = parseGoogleAuthArguments(["--root", "/tmp/olw", "--", "auth", "setup", "--enable-apis"]);
  assert.deepEqual(parsed.args, ["auth", "setup", "--enable-apis"]);
  assert.throws(() => parseGoogleAuthArguments(["--root", "/tmp/olw", "--", "drive", "list"]), /only gog auth/);
  assert.throws(() => parseGoogleAuthArguments(["--root", "/tmp/olw", "--", "auth", "logout"]), /unsupported gog auth/);
  assert.throws(() => parseGoogleAuthArguments(["--root", "/tmp/olw", "--", "auth", "list", "--home", "/tmp/other"]), /unsafe gog auth flag/);
  assert.throws(() => parseGoogleAuthArguments(["--root", "/tmp/olw", "--", "auth", "add", "lawyer@example.invalid", "--access-token", "synthetic"]), /unsafe gog auth flag/);
  assert.throws(() => parseGoogleAuthArguments(["--root", "/tmp/olw", "--", "auth", "add", "lawyer@example.invalid", "--manual"]), /unsafe gog auth flag/);
  assert.throws(() => parseGoogleAuthArguments(["--root", "/tmp/olw", "--", "auth", "setup", "--credentials", "/tmp/download.json"]), /staged private profile credential/);
  assert.throws(() => parseGoogleAuthArguments(["--root", "/tmp/olw", "--", "auth", "add", "lawyer@example.invalid", "--services", "gmail,admin"]), /unsupported Google surface/);
  const credentialPath = googleOauthCredentialPath("/tmp/olw");
  const staged = parseGoogleAuthArguments(["--root", "/tmp/olw", "--", "auth", "setup", "--credentials", credentialPath, "--services", "gmail,drive,docs"]);
  assert.equal(staged.credentialRequired, true);
});

test("Google root bootstrap requires exact approval, creates once, reads back and receipts replay", async () => {
  const root = await mkdtemp(resolve(tmpdir(), "olw-google-root-"));
  const account = "lawyer@example.invalid";
  const name = "Open Legal Workbench Private Root";
  const plan = prepareGoogleRoot({ account, name });
  const cliPlan = await runCli(["google-root-plan", "--account", account, "--name", name]);
  assert.equal(plan.execute, false);
  assert.equal(cliPlan.command, "google-root-plan");
  assert.equal(cliPlan.actionHash, plan.actionHash);
  assert.equal(plan.actionHash, prepareGoogleRoot({ account, name }).actionHash);
  let folder = null;
  let effects = 0;
  const invoke = async (_binary, args) => {
    if (args[0] === "auth") return { accounts: [{ email: account }] };
    if (args.includes("ls")) return { files: folder ? [folder] : [] };
    if (args.includes("mkdir")) { effects += 1; folder = { id: "root_private001", name, mimeType: "application/vnd.google-apps.folder" }; return folder; }
    if (args.includes("get")) return folder;
    throw new Error(`unexpected synthetic command: ${args.join(" ")}`);
  };
  await assert.rejects(() => executeGoogleRoot({ isolatedRoot: root, binaryPath: resolve(root, "bin", "gog"), account, name, approvedHash: "0".repeat(64), executor: "human-owner", invoke }), { code: "EXACT_APPROVAL_REQUIRED" });
  const first = await executeGoogleRoot({ isolatedRoot: root, binaryPath: resolve(root, "bin", "gog"), account, name, approvedHash: plan.actionHash, executor: "human-owner", invoke });
  const replay = await executeGoogleRoot({ isolatedRoot: root, binaryPath: resolve(root, "bin", "gog"), account, name, approvedHash: plan.actionHash, executor: "human-owner", invoke });
  assert.equal(first.created, true);
  assert.equal(first.readbackVerified, true);
  assert.equal(replay.replayed, true);
  assert.equal(replay.externalEffects, 0);
  assert.equal(effects, 1);
  if (process.platform !== "win32") assert.equal((await lstat(first.receiptPath)).mode & 0o077, 0);
});

test("Google root bootstrap fails closed for unauthorized account or ambiguous folder", async () => {
  const root = await mkdtemp(resolve(tmpdir(), "olw-google-root-negative-"));
  const account = "lawyer@example.invalid";
  const name = "Private Legal Root";
  const plan = prepareGoogleRoot({ account, name });
  const base = { isolatedRoot: root, binaryPath: resolve(root, "bin", "gog"), account, name, approvedHash: plan.actionHash, executor: "human-owner" };
  await assert.rejects(() => executeGoogleRoot({ ...base, invoke: async () => ({ accounts: [] }) }), { code: "GOOGLE_ACCOUNT_NOT_AUTHORIZED" });
  const invoke = async (_binary, args) => {
    if (args[0] === "auth") return { accounts: [{ email: account }] };
    if (args.includes("ls")) return { files: [{ id: "root_one", name }, { id: "root_two", name }] };
    throw new Error("create must not execute");
  };
  await assert.rejects(() => executeGoogleRoot({ ...base, invoke }), { code: "AMBIGUOUS_GOOGLE_ROOT" });
});

test("gogcli runner uses no shell, exact account guards and rejects privileged commands", async () => {
  const { root, config } = await fixture();
  const observed = [];
  const runner = createGogcliRunner({
    binaryPath: resolve(root, "bin", "gog"),
    isolatedRoot: root,
    config,
    parentEnv: { OLW_TEST_KEYRING_PASSWORD: "fixture" },
    invoke: async (path, args, env) => { observed.push({ path, args, env }); return { version: "0.37.0" }; }
  });
  const guarded = ["--account", config.account, "--readonly", "--gmail-no-send", "--no-input", "--json", "version"];
  await runner(guarded);
  assert.equal(observed[0].env.GOG_HOME, config.gogHome);
  await assert.rejects(() => runner(["--account", config.account, "--gmail-no-send", "--no-input", "--json", "admin"]), { code: "FORBIDDEN_GOGCLI_COMMAND" });
  const doctor = await doctorGogcli({ release, account: config.account, runner: async () => ({ version: "v0.37.0" }) });
  assert.equal(doctor.ok, true);
  await assert.rejects(() => doctorGogcli({ release, account: config.account, runner: async () => ({ version: "0.36.0" }) }), { code: "GOGCLI_VERSION_MISMATCH" });
});

test("live onboarding doctor is isolated and verifies exact account plus Drive root", async () => {
  const { root, config } = await fixture();
  const calls = [];
  const invoke = async (_path, args, env) => {
    calls.push({ args, env });
    if (args[0] === "auth") return { accounts: [{ email: config.account }] };
    if (args.includes("people")) return { email: config.account };
    if (args.includes("drive")) return { id: config.driveRootId };
    throw new Error("unexpected invocation");
  };
  const result = await inspectGogcliBinding({ binaryPath: resolve(root, "bin", "gog"), isolatedRoot: root, config, parentEnv: { OLW_TEST_KEYRING_PASSWORD: "fixture" }, invoke });
  assert.equal(result.ok, true);
  assert.equal(result.readbackVerified, true);
  assert.ok(calls.every((call) => call.env.GOG_HOME === config.gogHome && call.env.GOG_ACCOUNT === ""));
  await assert.rejects(() => inspectGogcliBinding({ binaryPath: resolve(root, "bin", "gog"), isolatedRoot: root, config, parentEnv: { OLW_TEST_KEYRING_PASSWORD: "fixture" }, invoke: async () => ({ accounts: [] }) }), { code: "GOOGLE_ACCOUNT_NOT_AUTHORIZED" });
});

test("all Workspace surfaces are deny-by-default and admin/discovery remain disabled", () => {
  const surfaces = new Set(Object.keys(GOOGLE_WORKSPACE_POLICY).map((key) => key.split(".")[0]));
  assert.deepEqual([...surfaces].sort(), ["admin", "calendar", "chat", "contacts", "discovery", "docs", "drive", "forms", "gmail", "meet", "sheets", "slides", "tasks"]);
  assert.equal(GOOGLE_WORKSPACE_POLICY["gmail.draft.create"], "executor");
  assert.equal(GOOGLE_WORKSPACE_POLICY["gmail.send"], "human-only");
  assert.equal(GOOGLE_WORKSPACE_POLICY["admin.call"], "disabled");
  assert.equal(GOOGLE_WORKSPACE_POLICY["discovery.call"], "disabled");
});

test("readonly call checks account and root, forces no-send, records readback and replays", async () => {
  const f = await fixture();
  const connector = new GoogleWorkspaceConnector({ config: f.config, isolatedRoot: f.root, receiptPath: f.receiptPath, runner: f.runner });
  const input = { query: "label:inbox", max: 2 };
  const first = await connector.readonly({ scope, operation: "gmail.search", input, actor: "act_research01" });
  const second = await connector.readonly({ scope, operation: "gmail.search", input, actor: "act_research01" });
  assert.equal(first.replayed, false);
  assert.equal(second.replayed, true);
  assert.ok(f.calls.every((args) => args.includes("--account") && args.includes("--gmail-no-send") && args.includes("--no-input") && args.includes("--json")));
  assert.ok(f.calls.at(-1).includes("--readonly"));
});

test("principal or Drive root mismatch fails before requested operation", async () => {
  const f = await fixture();
  const connector = new GoogleWorkspaceConnector({
    config: f.config,
    isolatedRoot: f.root,
    receiptPath: f.receiptPath,
    runner: async (args) => args.includes("people") ? { email: "wrong@example.invalid" } : { id: f.config.driveRootId }
  });
  await assert.rejects(() => connector.readonly({ scope, operation: "drive.list", input: { parentId: f.config.driveRootId }, actor: "act_research01" }), { code: "GOOGLE_ACCOUNT_MISMATCH" });
});

test("writes require exact approval, separate executor, verified readback and one effect", async () => {
  const f = await fixture();
  const connector = new GoogleWorkspaceConnector({ config: f.config, isolatedRoot: f.root, receiptPath: f.receiptPath, runner: f.runner });
  const prepared = connector.prepare({
    scope,
    operation: "gmail.draft.create",
    input: { to: "client@example.invalid", subject: "Synthetic draft", bodyFile: "/isolated/body.txt" },
    actor: "act_prepare01"
  });
  await assert.rejects(() => connector.execute(prepared, { approvedHash: "0".repeat(64), executor: "act_executor01", execute: async () => ({ readbackVerified: true }) }), { code: "EXACT_APPROVAL_REQUIRED" });
  await assert.rejects(() => connector.execute(prepared, { approvedHash: prepared.contentHash, executor: "act_prepare01", execute: async () => ({ readbackVerified: true }) }), { code: "SEPARATE_EXECUTOR_REQUIRED" });
  await assert.rejects(() => connector.execute(prepared, { approvedHash: prepared.contentHash, executor: "act_executor01", execute: async () => ({ readbackVerified: false }) }), { code: "UNVERIFIED_CONNECTOR_READBACK" });
  let effects = 0;
  const execute = async () => { effects += 1; return { readbackVerified: true, draftId: "draft_synthetic001", sent: false }; };
  const first = await connector.execute(prepared, { approvedHash: prepared.contentHash, executor: "act_executor01", execute });
  const replay = await connector.execute(prepared, { approvedHash: prepared.contentHash, executor: "act_executor01", execute });
  assert.equal(first.replayed, false);
  assert.equal(replay.replayed, true);
  assert.equal(effects, 1);
});

test("send, Meet join, Calendar response, admin and generic Discovery cannot execute", async () => {
  const f = await fixture();
  const connector = new GoogleWorkspaceConnector({ config: f.config, isolatedRoot: f.root, receiptPath: f.receiptPath, runner: f.runner });
  for (const operation of ["gmail.send", "meet.join", "calendar.respond"]) {
    assert.throws(() => connector.prepare({ scope, operation, input: {}, actor: "act_prepare01" }), { code: "OPERATION_NOT_PREPARABLE" });
  }
  for (const operation of ["admin.call", "discovery.call"]) {
    assert.throws(() => connector.prepare({ scope, operation, input: {}, actor: "act_prepare01" }), { code: "CONNECTOR_SURFACE_DISABLED" });
  }
});

test("configure-google stores one user-owned binding and rejects silent account replacement", async () => {
  const root = await mkdtemp(resolve(tmpdir(), "olw-google-config-"));
  await runCli(["init", "--root", root, "--firm-id", "frm_demo001", "--firm-name", "Synthetic Firm", "--jurisdiction", "XX-DEMO"]);
  const file = resolve(root, "google.json");
  const config = { schemaVersion: "1.0", enabled: true, account: "lawyer@example.invalid", driveRootId: "root_demo001", gogHome: resolve(root, "gog"), keyring: { backend: "file", passwordEnv: "OLW_GOG_KEYRING_PASSWORD" }, storageMode: "google-workspace" };
  await writeFile(file, `${JSON.stringify(config)}\n`);
  const first = await runCli(["configure-google", "--root", root, "--file", file]);
  const replay = await runCli(["configure-google", "--root", root, "--file", file]);
  assert.equal(first.replayed, false);
  assert.equal(first.keyringReady, true);
  assert.equal(first.keyringCreated, true);
  assert.equal(replay.replayed, true);
  assert.equal(replay.keyringCreated, false);
  assert.equal(Object.values(first).includes("OLW_GOG_KEYRING_PASSWORD"), false);
  await writeFile(file, `${JSON.stringify({ ...config, account: "other@example.invalid" })}\n`);
  await assert.rejects(() => runCli(["configure-google", "--root", root, "--file", file]), /binding differs/);
});

test("bind-google derives isolated implementation fields from account and Drive root", async () => {
  const root = await mkdtemp(resolve(tmpdir(), "olw-google-bind-"));
  await runCli(["init", "--root", root, "--firm-id", "frm_demo001", "--firm-name", "Synthetic Firm", "--jurisdiction", "XX-DEMO"]);
  const first = await runCli(["bind-google", "--root", root, "--account", "lawyer@example.invalid", "--drive-root-id", "root_demo001"]);
  const replay = await runCli(["bind-google", "--root", root, "--account", "lawyer@example.invalid", "--drive-root-id", "root_demo001"]);
  assert.equal(first.command, "bind-google");
  assert.equal(first.keyringReady, true);
  assert.equal(replay.replayed, true);
  const stored = JSON.parse(await readFile(resolve(root, "profiles", "open-legal-workbench", "state", "connectors", "google-workspace.json"), "utf8"));
  assert.equal(stored.gogHome, resolve(root, "gog"));
  assert.deepEqual(stored.keyring, { backend: "file", passwordEnv: "OLW_GOG_KEYRING_PASSWORD" });
  await assert.rejects(() => runCli(["bind-google", "--root", root, "--account", "wrong", "--drive-root-id", "root_demo001"]), /explicit Google account/);
});
