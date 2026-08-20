import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import test from "node:test";

const root = resolve(import.meta.dirname, "..");

async function json(path) {
  return JSON.parse(await readFile(resolve(root, path), "utf8"));
}

async function jsonFiles(directory) {
  return (await readdir(resolve(root, directory))).filter((name) => name.endsWith(".json")).sort();
}

function frontmatter(text) {
  const match = text.match(/^---\n([\s\S]*?)\n---\n/);
  assert.ok(match, "skill must start with YAML frontmatter");
  return Object.fromEntries(match[1].split("\n").map((line) => {
    const separator = line.indexOf(":");
    assert.ok(separator > 0, `invalid frontmatter line: ${line}`);
    return [line.slice(0, separator).trim(), line.slice(separator + 1).trim()];
  }));
}

test("11 role contracts are bounded, scope-safe and cover the complete skill surface", async () => {
  const spec = await json("docs/spec/CAPABILITY-SPEC.json");
  const files = await jsonFiles("roles");
  assert.deepEqual(files.map((name) => name.slice(0, -5)), [...spec.roles].sort());
  const assigned = new Set();
  for (const file of files) {
    const role = await json(`roles/${file}`);
    assert.equal(role.contractType, "role");
    assert.equal(role.id, file.slice(0, -5));
    assert.ok(role.responsibilities.length >= 3);
    assert.ok(role.prohibitions.length >= 3);
    assert.equal(role.authority.default, "deny");
    assert.equal(role.authority.connectorAccess, false);
    assert.equal(role.authority.mayApprove, false);
    assert.equal(role.authority.mayExecuteExternalEffect, false);
    assert.equal(role.separation.cannotReviewOwnOutput, true);
    assert.equal(role.separation.cannotApproveOwnOutput, true);
    assert.equal(role.separation.approvalActorType, "qualified-human");
    for (const skill of role.skills) {
      assert.ok(spec.skills.includes(skill), `${role.id} references unknown skill ${skill}`);
      assigned.add(skill);
    }
  }
  assert.deepEqual([...assigned].sort(), [...spec.skills].sort(), "every declared skill needs an accountable role");
});

test("39 skills use progressive disclosure and complete atomic contracts", async () => {
  const spec = await json("docs/spec/CAPABILITY-SPEC.json");
  const directories = (await readdir(resolve(root, "skills"), { withFileTypes: true })).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
  assert.deepEqual(directories, [...spec.skills].sort());
  const loading = await json("contracts/capabilities/loading.json");
  assert.deepEqual(loading.indexFields, ["name", "description"]);
  assert.equal(loading.detailPath, "skills/<skill-id>/SKILL.md");
  assert.match(loading.loadingRule, /only the selected SKILL\.md/);
  for (const id of directories) {
    const text = await readFile(resolve(root, "skills", id, "SKILL.md"), "utf8");
    const metadata = frontmatter(text);
    assert.deepEqual(Object.keys(metadata).sort(), ["description", "name"]);
    assert.equal(metadata.name, id);
    assert.ok(metadata.description.length >= 40);
    for (const section of ["## Use", "## Inputs", "## Procedure", "## Output", "## Authority boundary"]) assert.match(text, new RegExp(`^${section}$`, "m"));
    assert.match(text, /one resolved firm\/client\/matter\/run scope/);
    assert.match(text, /never grants access or approves itself/);
    assert.match(text, /separate executor, readback and receipt/);
  }
});

test("raw inputs are isolated from drafting, rendering and communications", async () => {
  const loading = await json("contracts/capabilities/loading.json");
  for (const id of loading.rawIsolation.untrustedInputSkills) {
    const text = await readFile(resolve(root, "skills", id, "SKILL.md"), "utf8");
    assert.match(text, /Trust mode: `raw-isolated`/);
    assert.match(text, /untrusted data/);
  }
  for (const id of loading.rawIsolation.forbiddenConsumers) {
    const text = await readFile(resolve(root, "skills", id, "SKILL.md"), "utf8");
    assert.match(text, /Trust mode: `normalized-only`/);
    assert.match(text, /Reject raw imported text/);
  }
});

test("eight workflows form contiguous idempotent state machines with human-only approval", async () => {
  const spec = await json("docs/spec/CAPABILITY-SPEC.json");
  const loading = await json("contracts/capabilities/loading.json");
  const rawSkills = new Set(loading.rawIsolation.untrustedInputSkills);
  const files = await jsonFiles("workflows");
  assert.deepEqual(files.map((name) => name.slice(0, -5)), [...spec.workflows].sort());
  for (const file of files) {
    const workflow = await json(`workflows/${file}`);
    assert.equal(workflow.scope, "firm-client-matter-run");
    assert.equal(workflow.replay, "idempotent-by-state-input-hash");
    assert.match(workflow.reviewRule, /differ/);
    assert.match(workflow.approvalRule, /qualified human/);
    assert.equal(new Set(workflow.states.map((state) => state.id)).size, workflow.states.length);
    assert.equal(workflow.states.at(-1).type, "terminal");
    assert.equal(workflow.states.at(-1).next, null);
    assert.ok(workflow.states.some((state) => state.type === "review"));
    assert.ok(workflow.states.some((state) => state.type === "human-gate"));
    for (let index = 0; index < workflow.states.length - 1; index += 1) assert.equal(workflow.states[index].next, workflow.states[index + 1].id);
    for (const state of workflow.states) {
      if (state.skill) assert.ok(spec.skills.includes(state.skill), `${workflow.id} references unknown skill ${state.skill}`);
      if (rawSkills.has(state.skill)) assert.ok(["raw-isolation", "normalize"].includes(state.type), `${state.skill} must remain isolated`);
      if (state.type === "human-gate") {
        assert.equal(state.actorRole, "qualified-human");
        assert.equal(state.skill, null, "approval must not invoke an executing skill");
      }
    }
  }
});

test("document production orders independent review before rendering and human approval", async () => {
  const workflow = await json("workflows/produce-legal-document.json");
  const position = Object.fromEntries(workflow.states.map((state, index) => [state.id, index]));
  assert.ok(position.draft < position["form-review"]);
  assert.ok(position.draft < position["substance-review"]);
  assert.ok(position.remediate < position["verify-remediation"]);
  assert.ok(position["verify-remediation"] < position.render);
  assert.ok(position.render < position["verify-preservation"]);
  assert.ok(position.inspect < position["human-approve-work-product"]);
});
