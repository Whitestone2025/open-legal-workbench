import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));

test("capability specification has the required neutral surface", async () => {
  const spec = JSON.parse(await readFile(resolve(root, "docs/spec/CAPABILITY-SPEC.json"), "utf8"));
  assert.equal(spec.roles.length, 11);
  assert.equal(spec.skills.length, 39);
  assert.equal(spec.workflows.length, 8);
  assert.equal(spec.externalEffectPolicy.default, "deny");
  assert.ok(spec.invariants.includes("approval-never-executes"));
  assert.ok(spec.invariants.includes("no-cross-scope-retrieval-or-write"));
});

test("fixtures are synthetic and preserve explicit scope", async () => {
  const firm = JSON.parse(await readFile(resolve(root, "fixtures/synthetic/firm.json"), "utf8"));
  const client = JSON.parse(await readFile(resolve(root, "fixtures/synthetic/client.json"), "utf8"));
  const matter = JSON.parse(await readFile(resolve(root, "fixtures/synthetic/matter.json"), "utf8"));
  assert.equal(firm.fixture, true);
  assert.equal(client.fixture, true);
  assert.equal(matter.fixture, true);
  assert.equal(client.firm_id, firm.firm_id);
  assert.equal(matter.firm_id, firm.firm_id);
  assert.equal(matter.client_id, client.client_id);
  assert.equal(firm.external_effects, "deny");
  assert.deepEqual(matter.facts, []);
});

test("repository has effective Apache-2.0 release-candidate metadata", async () => {
  const packageJson = JSON.parse(await readFile(resolve(root, "package.json"), "utf8"));
  const license = await readFile(resolve(root, "LICENSE"), "utf8");
  const clearance = await readFile(resolve(root, "docs/compliance/LICENSE-CLEARANCE.md"), "utf8");
  assert.equal(packageJson.private, false);
  assert.equal(packageJson.version, "0.1.0-rc.7");
  assert.equal(packageJson.license, "Apache-2.0");
  assert.match(license, /Apache License\s+Version 2\.0/);
  assert.match(clearance, /Decision: Apache-2\.0/);
});

test("Hermes Desktop is constrained to its native visible Browser pane", async () => {
  const config = await readFile(resolve(root, "config.yaml"), "utf8");
  const instructions = await readFile(resolve(root, ".hermes.md"), "utf8");
  assert.match(config, /disabled_toolsets:\n\s+- browser\n\s+- computer_use/);
  assert.match(config, /browser:\n\s+backend: off/);
  assert.match(instructions, /native `open_preview` and `read_preview`/);
  assert.match(instructions, /`browser_exec`,\nComputer Use, Chrome, Safari and any external browser are forbidden fallbacks/);
});
