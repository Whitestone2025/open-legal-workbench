import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import test from "node:test";
import release from "../integrations/google-workspace/gogcli-release.json" with { type: "json" };
import { assertPinnedRelease, createGogcliRunner, doctorGogcli, isolatedGogEnvironment, verifyReleaseAsset } from "../runtime/connectors/gogcli-toolchain.mjs";
import { GOOGLE_WORKSPACE_POLICY, GoogleWorkspaceConnector } from "../runtime/connectors/google-workspace-policy.mjs";
import { runCli } from "../scripts/olw.mjs";

const scope = { firmId: "frm_demo001", clientId: "cli_demo001", matterId: "mat_demo001", runId: "run_demo001" };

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

test("GOG_HOME and encrypted file keyring are isolated with no account fallback", async () => {
  const { root, config } = await fixture();
  const env = isolatedGogEnvironment({ isolatedRoot: root, gogHome: config.gogHome, keyringPasswordEnv: config.keyring.passwordEnv }, { OLW_TEST_KEYRING_PASSWORD: "fixture" });
  assert.equal(env.GOG_HOME, config.gogHome);
  assert.equal(env.GOG_KEYRING_BACKEND, "file");
  assert.equal(env.GOG_ACCOUNT, "");
  assert.equal(env.GOG_KEYRING_PASSWORD, "fixture");
  assert.throws(() => isolatedGogEnvironment({ isolatedRoot: root, gogHome: resolve(root, "..", "other"), keyringPasswordEnv: "MISSING" }, {}), { code: "GOG_HOME_OUTSIDE_PROFILE" });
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
  assert.equal(replay.replayed, true);
  await writeFile(file, `${JSON.stringify({ ...config, account: "other@example.invalid" })}\n`);
  await assert.rejects(() => runCli(["configure-google", "--root", root, "--file", file]), /binding differs/);
});
