import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { runCli } from "../scripts/olw.mjs";
import { LawyerWorkspace } from "../runtime/operations/lawyer-workspace.mjs";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const fixture = (...parts) => resolve(root, "fixtures", "synthetic", "operator", ...parts);

test("lawyer CLI creates scoped records, ingests a source and runs a replay-safe package", async () => {
  const temporary = await mkdtemp(resolve(tmpdir(), "olw-lawyer-cli-"));
  const isolatedRoot = resolve(temporary, "isolated");
  try {
    const initialized = await runCli(["init", "--root", isolatedRoot, "--firm-id", "frm_example001", "--firm-name", "Example Legal Practice", "--jurisdiction", "XX-DEMO"]);
    assert.equal(initialized.ok, true);
    const client = await runCli(["create-client", "--root", isolatedRoot, "--file", fixture("client.json"), "--actor-id", "lawyer-owner"]);
    assert.equal(client.clientId, "cli_example001");
    assert.equal((await runCli(["create-client", "--root", isolatedRoot, "--file", fixture("client.json"), "--actor-id", "lawyer-owner"])).replayed, true);
    const matter = await runCli(["open-matter", "--root", isolatedRoot, "--file", fixture("matter.json"), "--actor-id", "lawyer-owner"]);
    assert.equal(matter.matterId, "mat_example001");
    assert.equal((await runCli(["list-clients", "--root", isolatedRoot])).count, 1);
    assert.equal((await runCli(["list-matters", "--root", isolatedRoot, "--client-id", "cli_example001"])).count, 1);
    const ingested = await runCli(["ingest-source", "--root", isolatedRoot, "--scope-file", fixture("scope.json"), "--file", fixture("source.txt"), "--media-type", "text/plain", "--source-name", "synthetic-instructions.txt", "--observed-at", "2031-02-03T10:00:00.000Z", "--actor-id", "intake-specialist"]);
    assert.match(ingested.original.sha256, /^[a-f0-9]{64}$/);
    const first = await runCli(["run-package", "--root", isolatedRoot, "--file", fixture("run-package.json"), "--actor-id", "lawyer-owner"]);
    assert.deepEqual({ status: first.status, stages: first.stages, artifacts: first.artifacts, rendered: first.rendered, receipts: first.receipts, effects: first.externalEffects }, { status: "awaiting-professional-approval", stages: 11, artifacts: 25, rendered: 8, receipts: 11, effects: 0 });
    assert.match(first.renderDirectory, /rendered$/);
    const replay = await runCli(["run-package", "--root", isolatedRoot, "--file", fixture("run-package.json"), "--actor-id", "lawyer-owner"]);
    assert.equal(replay.replayed, true);
    const status = await runCli(["run-status", "--root", isolatedRoot, "--scope-file", fixture("scope.json")]);
    assert.equal(status.status, "awaiting-professional-approval");
    assert.equal(status.artifacts.length, 25);
    assert.equal(status.externalEffects, 0);
    assert.ok(status.controlReceipts >= 4);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
});

test("lawyer surface contract lists every executable lifecycle command", async () => {
  const contract = JSON.parse(await readFile(resolve(root, "contracts/operations/lawyer-surface.json"), "utf8"));
  for (const command of ["create-client", "open-matter", "list-clients", "list-matters", "ingest-source", "run-package", "run-status", "install-google-connector", "google-root-plan", "google-root-create", "bind-google", "google-auth", "google-doctor"]) assert.ok(contract.commands.includes(command));
  assert.deepEqual(contract.requiredOrder, ["firm", "client", "conflict", "engagement", "matter", "run"]);
  assert.ok(contract.invariants.includes("operation-bound-to-registered-decision-hashes"));
  assert.ok(contract.invariants.includes("render-directory-returned-to-operator"));
});

test("matter gates and registered decisions fail closed", async () => {
  const temporary = await mkdtemp(resolve(tmpdir(), "olw-lawyer-gates-"));
  const isolatedRoot = resolve(temporary, "isolated");
  try {
    await runCli(["init", "--root", isolatedRoot, "--firm-id", "frm_example001", "--firm-name", "Example Legal Practice", "--jurisdiction", "XX-DEMO"]);
    await runCli(["create-client", "--root", isolatedRoot, "--file", fixture("client.json"), "--actor-id", "lawyer-owner"]);
    const badMatter = JSON.parse(await readFile(fixture("matter.json"), "utf8"));
    badMatter.conflict.outcome = "pending";
    const badPath = resolve(temporary, "bad-matter.json");
    await writeFile(badPath, `${JSON.stringify(badMatter)}\n`);
    await assert.rejects(runCli(["open-matter", "--root", isolatedRoot, "--file", badPath, "--actor-id", "lawyer-owner"]), /conflict clearance is required/);
    await runCli(["open-matter", "--root", isolatedRoot, "--file", fixture("matter.json"), "--actor-id", "lawyer-owner"]);
    const badRun = JSON.parse(await readFile(fixture("run-package.json"), "utf8"));
    badRun.conflict.recordHash = "different-conflict-record";
    const badRunPath = resolve(temporary, "bad-run.json");
    await writeFile(badRunPath, `${JSON.stringify(badRun)}\n`);
    const workspace = new LawyerWorkspace({ isolatedRoot });
    await assert.rejects(workspace.runPackage(badRun, badRunPath, "lawyer-owner"), /conflict decision differs/);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
});
