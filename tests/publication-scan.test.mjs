import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { scanTree } from "../scripts/scan-publication.mjs";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));

test("repository passes its publication scanner", async () => {
  const report = await scanTree(root);
  assert.equal(report.ok, true, JSON.stringify(report.findings, null, 2));
  assert.equal(report.findings.length, 0);
});

test("scanner rejects sensitive classes without returning matched values", async () => {
  const temp = await mkdtemp(resolve(tmpdir(), "olw-scan-"));
  try {
    await mkdir(resolve(temp, "sample"));
    const privateToken = ["We", "Law"].join("");
    const privateCase = ["HW", "REAL", "-007"].join("");
    const unsafePath = ["/", "Users", "/", "sample", "/private"].join("");
    const secret = ["api", "_key", "=\"", "1234567890", "\""].join("");
    const personalIdentifier = ["ABCD", "010203", "H", "DFLRN", "0", "1"].join("");
    const phone = ["+52", "5512345678"].join("");
    const raw = [privateToken, privateCase, unsafePath, secret, personalIdentifier, phone].join("\n");
    await writeFile(resolve(temp, "sample", "unsafe.txt"), raw);
    const report = await scanTree(temp);
    assert.equal(report.ok, false);
    const categories = new Set(report.findings.map((item) => item.category));
    assert.ok(categories.has("private_brand_identity"));
    assert.ok(categories.has("private_program_id"));
    assert.ok(categories.has("absolute_user_path"));
    assert.ok(categories.has("possible_secret"));
    assert.ok(categories.has("possible_personal_identifier"));
    assert.ok(categories.has("possible_phone_number"));
    assert.equal(JSON.stringify(report).includes(raw), false);
    for (const fragment of raw.split("\n")) {
      assert.equal(JSON.stringify(report).includes(fragment), false);
    }
  } finally {
    await rm(temp, { recursive: true });
  }
});

test("scanner rejects credential filenames, private state roots and private-key material without exposing content", async () => {
  const temp = await mkdtemp(resolve(tmpdir(), "olw-credential-path-scan-"));
  try {
    await mkdir(resolve(temp, "credentials"));
    await writeFile(resolve(temp, "client_secret_local.json"), "{}\n");
    await writeFile(resolve(temp, "credentials", "placeholder.txt"), "no token-shaped value\n");
    const privateKeyMarker = ["-----BEGIN ", "PRIVATE KEY-----"].join("");
    await writeFile(resolve(temp, "signing.pem"), `${privateKeyMarker}\nsynthetic\n`);
    const report = await scanTree(temp);
    assert.equal(report.ok, false);
    const categories = new Set(report.findings.map((item) => item.category));
    assert.ok(categories.has("credential_file_path"));
    assert.ok(categories.has("private_key_material"));
    assert.equal(JSON.stringify(report).includes("synthetic"), false);
  } finally {
    await rm(temp, { recursive: true });
  }
});
