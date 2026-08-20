#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { buildSbom } from "../runtime/security/sbom.mjs";

const sbom = buildSbom();
if (process.argv.includes("--check")) {
  assert.deepEqual(JSON.parse(await readFile(resolve("sbom.cdx.json"), "utf8")), sbom, "committed SBOM is stale");
  process.stdout.write(`${JSON.stringify({ components: sbom.components.length, deterministic: true, ok: true }, null, 2)}\n`);
} else process.stdout.write(`${JSON.stringify(sbom, null, 2)}\n`);
