import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { access, lstat, readFile, readdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { hashCanonical, immutable } from "../core/canonical-json.mjs";
import { assertControl } from "../core/errors.mjs";
import { assertId } from "../core/ids.mjs";
import { exactScope } from "../core/scope.mjs";
import { appendReceipt, readReceiptLedger } from "../hermes/receipt-ledger.mjs";
import { atomicWriteFile } from "../profile/profile-state.mjs";
import { LocalStorageBackend } from "../storage/local-storage-backend.mjs";
import { FirmOperationEngine } from "./firm-operation-engine.mjs";

async function exists(path) { try { await access(path); return true; } catch { return false; } }
function sha256(bytes) { return createHash("sha256").update(bytes).digest("hex"); }
function text(value, label) { assertControl(typeof value === "string" && value.trim().length > 0, "INVALID_RECORD", `${label} is required`); return value.trim(); }
function exactKeys(value, keys, label) {
  assertControl(value && typeof value === "object" && !Array.isArray(value), "INVALID_RECORD", `${label} must be an object`);
  assertControl(Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key)), "INVALID_RECORD", `${label} fields must be exact`);
}

async function readJson(path) { return JSON.parse(await readFile(path, "utf8")); }

async function readRegularFile(pathInput) {
  const path = resolve(pathInput);
  const metadata = await lstat(path);
  assertControl(metadata.isSymbolicLink() === false && metadata.isFile(), "SOURCE_FILE_INVALID", "source must be a regular non-symlink file");
  return { path, bytes: await readFile(path) };
}

export class LawyerWorkspace {
  constructor({ isolatedRoot, clock = () => new Date() }) {
    this.isolatedRoot = resolve(isolatedRoot);
    this.profileRoot = resolve(this.isolatedRoot, "profiles", "open-legal-workbench");
    this.workspaceRoot = resolve(this.profileRoot, "workspace");
    this.controlRoot = resolve(this.workspaceRoot, "control");
    this.storageRoot = resolve(this.workspaceRoot, "legal-store");
    this.receiptsPath = resolve(this.controlRoot, "receipts.ndjson");
    this.clock = clock;
    this.storage = new LocalStorageBackend({ workspaceRoot: this.storageRoot, clock });
    this.engine = new FirmOperationEngine({ workspaceRoot: this.storageRoot, clock });
  }

  async #firm() {
    const firm = await readJson(resolve(this.workspaceRoot, "firm.json"));
    assertId(firm.firmId, "frm");
    return firm;
  }

  #clientPath(clientId) { assertId(clientId, "cli"); return resolve(this.controlRoot, "clients", `${clientId}.json`); }
  #matterPath(matterId) { assertId(matterId, "mat"); return resolve(this.controlRoot, "matters", `${matterId}.json`); }
  #runPath(runId) { assertId(runId, "run"); return resolve(this.controlRoot, "runs", `${runId}.json`); }

  async #put(path, record, kind, actorId) {
    text(actorId, "actorId");
    let replayed = false;
    if (await exists(path)) {
      assert.deepEqual(await readJson(path), record, `${kind} already exists with different content`);
      replayed = true;
    } else await atomicWriteFile(path, `${JSON.stringify(record, null, 2)}\n`);
    const receipt = await appendReceipt(this.receiptsPath, { kind, actorId, occurredAt: this.clock().toISOString(), recordId: record.runId ?? record.matterId ?? record.clientId, contentHash: hashCanonical(record) }, { idempotencyKey: hashCanonical({ kind, record }) });
    return { record: immutable(record), replayed: replayed || receipt.replayed, receipt: receipt.record };
  }

  async createClient(input, actorId) {
    exactKeys(input, ["schemaVersion", "firmId", "clientId", "displayName", "contacts", "classification"], "client");
    assertControl(input.schemaVersion === "1.0", "INVALID_RECORD", "client schema version is invalid");
    assertId(input.firmId, "frm"); assertId(input.clientId, "cli"); text(input.displayName, "displayName");
    assertControl(Array.isArray(input.contacts), "INVALID_RECORD", "contacts must be an array");
    text(input.classification, "classification");
    const firm = await this.#firm();
    assertControl(firm.firmId === input.firmId, "FIRM_SCOPE_MISMATCH", "client does not belong to the initialized firm");
    return this.#put(this.#clientPath(input.clientId), immutable(input), "client.created", actorId);
  }

  async openMatter(input, actorId) {
    exactKeys(input, ["schemaVersion", "firmId", "clientId", "matterId", "title", "jurisdiction", "confidentiality", "responsibleActor", "conflict", "engagement"], "matter");
    assertControl(input.schemaVersion === "1.0", "INVALID_RECORD", "matter schema version is invalid");
    assertId(input.firmId, "frm"); assertId(input.clientId, "cli"); assertId(input.matterId, "mat");
    for (const key of ["title", "jurisdiction", "confidentiality", "responsibleActor"]) text(input[key], key);
    exactKeys(input.conflict, ["decisionId", "outcome", "actorType", "decidedBy", "recordHash"], "conflict");
    exactKeys(input.engagement, ["decisionId", "outcome", "actorType", "decidedBy", "recordHash"], "engagement");
    assertControl(input.conflict.outcome === "cleared" && input.conflict.actorType === "qualified-human", "CONFLICT_NOT_CLEARED", "qualified-human conflict clearance is required");
    assertControl(input.engagement.outcome === "accepted" && input.engagement.actorType === "qualified-human", "ENGAGEMENT_NOT_ACCEPTED", "qualified-human engagement acceptance is required");
    const firm = await this.#firm();
    const client = await readJson(this.#clientPath(input.clientId));
    assertControl(firm.firmId === input.firmId && client.firmId === input.firmId, "FIRM_SCOPE_MISMATCH", "matter firm scope is invalid");
    return this.#put(this.#matterPath(input.matterId), immutable(input), "matter.opened", actorId);
  }

  async listClients() {
    const directory = resolve(this.controlRoot, "clients");
    if (!(await exists(directory))) return [];
    const names = (await readdir(directory)).filter((name) => name.endsWith(".json")).sort();
    return Promise.all(names.map(async (name) => readJson(resolve(directory, name))));
  }

  async listMatters(clientId) {
    assertId(clientId, "cli");
    const directory = resolve(this.controlRoot, "matters");
    if (!(await exists(directory))) return [];
    const names = (await readdir(directory)).filter((name) => name.endsWith(".json")).sort();
    return (await Promise.all(names.map(async (name) => readJson(resolve(directory, name))))).filter((record) => record.clientId === clientId);
  }

  async #assertMatterScope(scope) {
    const firm = await this.#firm();
    const client = await readJson(this.#clientPath(scope.clientId));
    const matter = await readJson(this.#matterPath(scope.matterId));
    assertControl(firm.firmId === scope.firmId && client.firmId === scope.firmId && matter.firmId === scope.firmId && matter.clientId === scope.clientId, "MATTER_SCOPE_MISMATCH", "scope is not registered to this firm/client/matter");
    return { firm, client, matter };
  }

  async ingestSource({ scope: scopeInput, sourcePath, mediaType, sourceName, observedAt, actorId }) {
    const scope = exactScope(scopeInput);
    await this.#assertMatterScope(scope);
    const source = await readRegularFile(sourcePath);
    const original = await this.storage.putOriginal({ scope, bytes: source.bytes, mediaType: text(mediaType, "mediaType"), sourceName: text(sourceName, "sourceName"), observedAt: text(observedAt, "observedAt"), actorId: text(actorId, "actorId") });
    const receipt = await appendReceipt(this.receiptsPath, { kind: "source.ingested", actorId, occurredAt: this.clock().toISOString(), recordId: original.evidenceId, contentHash: original.sha256, scope }, { idempotencyKey: hashCanonical({ kind: "source.ingested", scope, sha256: original.sha256 }) });
    return { original, replayed: receipt.replayed, receipt: receipt.record };
  }

  async prepareOperation(spec, specPath) {
    exactKeys(spec, ["schemaVersion", "scope", "firm", "client", "conflict", "engagement", "matter", "original", "intake", "research", "documentFiles", "consistencyKeys", "review", "delivery", "actors"], "operation");
    assertControl(spec.schemaVersion === "1.0", "INVALID_OPERATION", "operation schema version is invalid");
    const scope = exactScope(spec.scope);
    const registered = await this.#assertMatterScope(scope);
    assertControl(hashCanonical(registered.matter.conflict) === hashCanonical(spec.conflict), "CONFLICT_BINDING_MISMATCH", "operation conflict decision differs from the registered matter");
    assertControl(hashCanonical(registered.matter.engagement) === hashCanonical(spec.engagement), "ENGAGEMENT_BINDING_MISMATCH", "operation engagement decision differs from the registered matter");
    assertControl(spec.firm.firmId === registered.firm.firmId && spec.firm.displayName === registered.firm.name, "FIRM_BINDING_MISMATCH", "operation firm differs from the initialized firm");
    assertControl(spec.client.firmId === registered.client.firmId && spec.client.clientId === registered.client.clientId && spec.client.displayName === registered.client.displayName, "CLIENT_BINDING_MISMATCH", "operation client differs from the registered client");
    assertControl(spec.matter.firmId === registered.matter.firmId && spec.matter.clientId === registered.matter.clientId && spec.matter.matterId === registered.matter.matterId && spec.matter.title === registered.matter.title, "MATTER_BINDING_MISMATCH", "operation matter differs from the registered matter");
    exactKeys(spec.original, ["path", "mediaType", "sourceName", "observedAt"], "original");
    const base = dirname(resolve(specPath));
    const original = await readRegularFile(resolve(base, spec.original.path));
    assertControl(Array.isArray(spec.documentFiles) && spec.documentFiles.length > 0, "INVALID_OPERATION", "documentFiles are required");
    const documents = [];
    for (const path of spec.documentFiles) {
      const file = await readRegularFile(resolve(base, path));
      documents.push(JSON.parse(file.bytes.toString("utf8")));
    }
    return { ...spec, original: { ...spec.original, bytes: original.bytes }, documents, scope, documentFiles: undefined };
  }

  async runPackage(spec, specPath, actorId) {
    const operation = await this.prepareOperation(spec, specPath);
    delete operation.documentFiles;
    const result = await this.engine.run(operation);
    const runRecord = { schemaVersion: "1.0", ...operation.scope, runId: operation.scope.runId, status: result.state.status, inputHash: result.state.inputHash, artifactCount: result.state.artifacts.length, receiptCount: result.receipts.length };
    const stored = await this.#put(this.#runPath(operation.scope.runId), runRecord, "run.recorded", actorId);
    return { state: result.state, receipts: result.receipts, renderDirectory: result.renderDirectory, replayed: result.replayed, registryReplayed: stored.replayed };
  }

  async runStatus(scopeInput) {
    const scope = exactScope(scopeInput);
    await this.#assertMatterScope(scope);
    const run = await readJson(this.#runPath(scope.runId));
    const operation = await this.engine.status(scope);
    return { run, operation, renderDirectory: operation.renderDirectory, controlReceipts: await readReceiptLedger(this.receiptsPath) };
  }
}
