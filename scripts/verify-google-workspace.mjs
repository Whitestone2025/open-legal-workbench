#!/usr/bin/env node

import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { GoogleWorkspaceConnector, GOOGLE_WORKSPACE_POLICY } from "../runtime/connectors/google-workspace-policy.mjs";
import release from "../integrations/google-workspace/gogcli-release.json" with { type: "json" };
import { assertPinnedRelease } from "../runtime/connectors/gogcli-toolchain.mjs";

const root = await mkdtemp(resolve(tmpdir(), "olw-google-canary-"));
const account = "lawyer@example.invalid";
const driveRootId = "root_demo001";
const calls = [];
const runner = async (args) => {
  calls.push(args);
  if (args.includes("people") && args.includes("me")) return { email: account };
  if (args.includes("drive") && args.includes("get") && args.includes(driveRootId)) return { id: driveRootId };
  return { synthetic: true, records: [] };
};
const connector = new GoogleWorkspaceConnector({
  config: { schemaVersion: "1.0", enabled: true, account, driveRootId, gogHome: resolve(root, "gog"), keyring: { backend: "file", passwordEnv: "OLW_GOG_KEYRING_PASSWORD" }, storageMode: "google-workspace" },
  isolatedRoot: root,
  receiptPath: resolve(root, "receipts.ndjson"),
  runner
});
const scope = { firmId: "frm_demo001", clientId: "cli_demo001", matterId: "mat_demo001", runId: "run_demo001" };
const first = await connector.readonly({ scope, operation: "drive.list", input: { parentId: driveRootId }, actor: "act_canary01" });
const replay = await connector.readonly({ scope, operation: "drive.list", input: { parentId: driveRootId }, actor: "act_canary01" });
const prepared = connector.prepare({ scope, operation: "gmail.draft.create", input: { to: "client@example.invalid", subject: "Synthetic draft", bodyFile: "/isolated/synthetic.txt" }, actor: "act_prepare01" });
let effects = 0;
const executed = await connector.execute(prepared, { approvedHash: prepared.contentHash, executor: "act_executor01", execute: async () => { effects += 1; return { draftId: "draft_synthetic001", sent: false, readbackVerified: true }; } });
const executedReplay = await connector.execute(prepared, { approvedHash: prepared.contentHash, executor: "act_executor01", execute: async () => { effects += 1; return { draftId: "duplicate", sent: false, readbackVerified: true }; } });

assertPinnedRelease(release);
process.stdout.write(`${JSON.stringify({
  schemaVersion: "1.0",
  verifier: "google-workspace-synthetic-canary",
  liveGoogleCalls: 0,
  credentialsUsed: 0,
  gogcli: { version: release.version, tagCommit: release.tagCommit, releaseAssetsPinned: Object.keys(release.releaseAssets).length, vendored: release.vendored },
  policyOperations: Object.keys(GOOGLE_WORKSPACE_POLICY).length,
  surfaces: [...new Set(Object.keys(GOOGLE_WORKSPACE_POLICY).map((key) => key.split(".")[0]))].sort(),
  readonly: { firstReplayed: first.replayed, replayReplayed: replay.replayed },
  draftOnly: { effects, sent: false, firstReplayed: executed.replayed, replayReplayed: executedReplay.replayed },
  invocationGuards: { explicitAccount: calls.every((args) => args.includes("--account")), gmailNoSend: calls.every((args) => args.includes("--gmail-no-send")), noInput: calls.every((args) => args.includes("--no-input")), json: calls.every((args) => args.includes("--json")) },
  adminDisabled: GOOGLE_WORKSPACE_POLICY["admin.call"] === "disabled",
  genericDiscoveryWriteDisabled: GOOGLE_WORKSPACE_POLICY["discovery.call"] === "disabled",
  ok: effects === 1 && replay.replayed && executedReplay.replayed
}, null, 2)}\n`);
