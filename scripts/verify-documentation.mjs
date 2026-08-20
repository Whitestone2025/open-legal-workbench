#!/usr/bin/env node
import assert from "node:assert/strict";
import { access, readFile, readdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const required = ["README.md", "README.es.md", "SECURITY.md", "docs/manuals/LAWYER-MANUAL.md", "docs/manuals/MAINTAINER-GUIDE.md", "docs/manuals/PACK-AUTHORING.md", "docs/manuals/TROUBLESHOOTING.md", "docs/demo/SYNTHETIC-CASE.md"];
for (const path of required) await access(resolve(root, path));
const markdown = required.filter((path) => !path.startsWith("docs/")).map((path) => resolve(root, path));
async function walk(path) { for (const entry of await readdir(path, { withFileTypes: true })) { const absolute = resolve(path, entry.name); if (entry.isDirectory()) await walk(absolute); else if (entry.name.endsWith(".md")) markdown.push(absolute); } }
await walk(resolve(root, "docs"));
let localLinks = 0;
for (const file of markdown) {
  const text = await readFile(file, "utf8");
  assert.doesNotMatch(text, /\b(?:TODO|TBD|FIXME)\b/, `${file} contains an unresolved documentation marker`);
  for (const match of text.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)) {
    const target = match[1].split("#")[0];
    if (!target || /^(?:https?:|mailto:)/.test(target)) continue;
    await access(resolve(dirname(file), target));
    localLinks += 1;
  }
}
const lawyer = await readFile(resolve(root, "docs/manuals/LAWYER-MANUAL.md"), "utf8");
for (const concept of ["conflict", "engagement", "cannot_assess", "DOCX", "approval", "Google Workspace", "backup", "synthetic case", "create-client", "open-matter", "ingest-source", "run-package", "run-status"]) assert.match(lawyer, new RegExp(concept, "i"));
const troubleshooting = await readFile(resolve(root, "docs/manuals/TROUBLESHOOTING.md"), "utf8");
for (const code of ["CONFLICT_NOT_CLEARED", "OPERATION_INPUT_CONFLICT", "PACK_SIGNATURE_REQUIRED", "GOOGLE_ACCOUNT_MISMATCH"]) assert.ok(troubleshooting.includes(code));
process.stdout.write(`${JSON.stringify({ schemaVersion: "1.0", verifier: "documentation", markdownFiles: markdown.length, requiredManuals: required.length, localLinksVerified: localLinks, unresolvedMarkers: 0, ok: true }, null, 2)}\n`);
