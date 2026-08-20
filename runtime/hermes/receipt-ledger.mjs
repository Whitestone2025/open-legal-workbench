import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, open, readFile, rename, rm } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { canonicalJson } from "../core/canonical-json.mjs";

function digest(value) {
  return createHash("sha256").update(value).digest("hex");
}

async function acquire(path) {
  const lock = `${path}.lock`;
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  for (let attempt = 0; attempt < 200; attempt += 1) {
    try {
      await mkdir(lock, { mode: 0o700 });
      return async () => rm(lock, { recursive: true, force: true });
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      await new Promise((done) => setTimeout(done, 5));
    }
  }
  throw new Error(`receipt ledger is busy: ${path}`);
}

export async function readReceiptLedger(path) {
  let text = "";
  try {
    text = await readFile(path, "utf8");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  const records = text.trim() ? text.trimEnd().split("\n").map(JSON.parse) : [];
  let previousHash = null;
  for (let index = 0; index < records.length; index += 1) {
    const record = records[index];
    assert.equal(record.sequence, index + 1, "receipt sequence is discontinuous");
    assert.equal(record.previousHash, previousHash, "receipt chain is broken");
    const { receiptHash, ...body } = record;
    assert.equal(receiptHash, digest(canonicalJson(body)), "receipt hash is invalid");
    previousHash = receiptHash;
  }
  return records;
}

export async function appendReceipt(pathInput, body, { idempotencyKey } = {}) {
  const path = resolve(pathInput);
  const release = await acquire(path);
  try {
    const records = await readReceiptLedger(path);
    if (idempotencyKey) {
      const existing = records.find((record) => record.idempotencyKey === idempotencyKey);
      if (existing) return { record: existing, replayed: true };
    }
    const recordBody = {
      schemaVersion: "1.0",
      receiptId: `rcp_${randomUUID().replaceAll("-", "")}`,
      sequence: records.length + 1,
      previousHash: records.at(-1)?.receiptHash ?? null,
      idempotencyKey: idempotencyKey ?? null,
      ...body
    };
    const record = { ...recordBody, receiptHash: digest(canonicalJson(recordBody)) };
    const next = `${records.map((item) => JSON.stringify(item)).join("\n")}${records.length ? "\n" : ""}${JSON.stringify(record)}\n`;
    const temporary = `${path}.tmp-${process.pid}-${randomUUID()}`;
    const handle = await open(temporary, "wx", 0o600);
    try {
      await handle.writeFile(next);
      await handle.sync();
    } finally {
      await handle.close();
    }
    await rename(temporary, path);
    return { record, replayed: false };
  } finally {
    await release();
  }
}
