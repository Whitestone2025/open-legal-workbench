import { resolve } from "node:path";
import { hashCanonical, immutable } from "../core/canonical-json.mjs";
import { assertControl } from "../core/errors.mjs";
import { pathWithin } from "../core/path-safety.mjs";
import { exactScope } from "../core/scope.mjs";
import { appendReceipt, readReceiptLedger } from "../hermes/receipt-ledger.mjs";

const POLICY = Object.freeze({
  "gmail.search": "readonly", "gmail.get": "readonly", "gmail.draft.create": "executor", "gmail.send": "human-only",
  "drive.get": "readonly", "drive.list": "readonly", "drive.create": "executor", "drive.update": "executor", "drive.share": "external-effect",
  "docs.get": "readonly", "docs.create": "executor", "docs.update": "executor",
  "sheets.get": "readonly", "sheets.update": "executor",
  "slides.get": "readonly", "slides.create": "executor", "slides.update": "executor",
  "forms.get": "readonly", "forms.create": "executor", "forms.update": "executor",
  "calendar.list": "readonly", "calendar.create": "external-effect", "calendar.update": "external-effect", "calendar.respond": "human-only",
  "meet.get": "readonly", "meet.create": "external-effect", "meet.join": "human-only",
  "contacts.list": "readonly", "contacts.create": "executor", "contacts.update": "executor",
  "tasks.list": "readonly", "tasks.create": "executor", "tasks.update": "executor",
  "chat.list": "readonly", "chat.send": "external-effect",
  "admin.call": "disabled", "discovery.call": "disabled"
});

export function validateGoogleWorkspaceConfig(config, isolatedRoot) {
  assertControl(config?.enabled === true, "CONNECTOR_DISABLED", "Google Workspace connector is disabled");
  assertControl(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(config.account ?? ""), "INVALID_GOOGLE_ACCOUNT", "an explicit Google account is required");
  assertControl(/^[A-Za-z0-9_-]{8,}$/.test(config.driveRootId ?? ""), "INVALID_DRIVE_ROOT", "an explicit Drive root id is required");
  assertControl(config.keyring?.backend === "file" && /^[A-Z][A-Z0-9_]+$/.test(config.keyring?.passwordEnv ?? ""), "INVALID_KEYRING", "encrypted file keyring configuration is required");
  const root = resolve(isolatedRoot);
  const gogHome = resolve(config.gogHome);
  assertControl(pathWithin(root, gogHome) && gogHome !== root, "GOG_HOME_OUTSIDE_PROFILE", "GOG_HOME must be isolated");
  assertControl(["local", "google-workspace"].includes(config.storageMode), "INVALID_STORAGE_MODE", "one canonical storage mode is required");
  return immutable({ ...config, gogHome });
}

function safeArgs(operation, input = {}) {
  const value = (key) => {
    assertControl(typeof input[key] === "string" && input[key].length > 0, "INVALID_CONNECTOR_INPUT", `${key} is required`);
    return input[key];
  };
  const table = {
    "gmail.search": () => ["gmail", "search", value("query"), "--max", String(input.max ?? 20)],
    "gmail.get": () => ["gmail", "get", value("messageId"), "--sanitize-content"],
    "gmail.draft.create": () => ["gmail", "drafts", "create", "--to", value("to"), "--subject", value("subject"), "--body-file", value("bodyFile")],
    "drive.get": () => ["drive", "get", value("fileId")],
    "drive.list": () => ["drive", "ls", "--parent", value("parentId")],
    "docs.get": () => ["docs", "cat", value("documentId")],
    "sheets.get": () => ["sheets", "get", value("spreadsheetId"), value("range")],
    "slides.get": () => ["slides", "get", value("presentationId")],
    "forms.get": () => ["forms", "get", value("formId")],
    "calendar.list": () => ["calendar", "events", "--calendar", value("calendarId")],
    "meet.get": () => ["meet", "get", value("conferenceId")],
    "contacts.list": () => ["contacts", "list"],
    "tasks.list": () => ["tasks", "list", "--tasklist", value("taskListId")],
    "chat.list": () => ["chat", "spaces", "list"]
  };
  assertControl(table[operation], "UNIMPLEMENTED_CONNECTOR_OPERATION", "operation has no exact command mapping");
  return table[operation]();
}

export class GoogleWorkspaceConnector {
  constructor({ config, isolatedRoot, receiptPath, runner }) {
    this.config = validateGoogleWorkspaceConfig(config, isolatedRoot);
    assertControl(typeof runner === "function", "INVALID_CONNECTOR_RUNNER", "typed connector runner is required");
    this.runner = runner;
    this.receiptPath = resolve(receiptPath);
  }

  policy(operation) {
    const mode = POLICY[operation];
    assertControl(mode, "UNKNOWN_CONNECTOR_OPERATION", "operation is not allowlisted");
    assertControl(mode !== "disabled", "CONNECTOR_SURFACE_DISABLED", "admin and generic Discovery writes are disabled");
    return mode;
  }

  invocation(args, readonly = false) {
    return ["--account", this.config.account, ...(readonly ? ["--readonly"] : []), "--gmail-no-send", "--no-input", "--json", ...args];
  }

  async assertBinding() {
    const principal = await this.runner(this.invocation(["people", "me"], true));
    assertControl(principal?.email === this.config.account, "GOOGLE_ACCOUNT_MISMATCH", "connector principal readback mismatch");
    const root = await this.runner(this.invocation(["drive", "get", this.config.driveRootId], true));
    assertControl(root?.id === this.config.driveRootId, "DRIVE_ROOT_MISMATCH", "Drive root readback mismatch");
    return immutable({ account: principal.email, driveRootId: root.id });
  }

  async readonly({ scope: scopeInput, operation, input, actor }) {
    const scope = exactScope(scopeInput);
    assertControl(this.policy(operation) === "readonly", "READONLY_MODE_REQUIRED", "operation is not readonly");
    const binding = await this.assertBinding();
    const result = await this.runner(this.invocation(safeArgs(operation, input), true));
    const idempotencyKey = hashCanonical({ scope, operation, input, binding });
    const receipt = await appendReceipt(this.receiptPath, { kind: "google.read", scope, actor, operation, binding, resultHash: hashCanonical(result) }, { idempotencyKey });
    return Object.freeze({ result: immutable(result), receipt: receipt.record, replayed: receipt.replayed });
  }

  prepare({ scope: scopeInput, operation, input, actor }) {
    const scope = exactScope(scopeInput);
    const mode = this.policy(operation);
    assertControl(mode !== "readonly" && mode !== "human-only", "OPERATION_NOT_PREPARABLE", "operation cannot be prepared for system execution");
    const prepared = { schemaVersion: "1.0", scope, operation, mode, input: immutable(input), account: this.config.account, driveRootId: this.config.driveRootId, actor };
    return Object.freeze({ ...prepared, contentHash: hashCanonical(prepared) });
  }

  async execute(prepared, { approvedHash, executor, execute }) {
    assertControl(typeof executor === "string" && executor && executor !== prepared.actor, "SEPARATE_EXECUTOR_REQUIRED", "executor must be explicit and separate");
    assertControl(approvedHash === prepared.contentHash, "EXACT_APPROVAL_REQUIRED", "approval does not bind the prepared action");
    assertControl(typeof execute === "function", "TYPED_EXECUTOR_REQUIRED", "a typed executor is required");
    const binding = await this.assertBinding();
    const idempotencyKey = hashCanonical({ contentHash: prepared.contentHash, executor, binding });
    const prior = (await readReceiptLedger(this.receiptPath)).find((record) => record.idempotencyKey === idempotencyKey);
    if (prior) return Object.freeze({ receipt: prior, replayed: true });
    const result = await execute({ prepared, binding });
    assertControl(result?.readbackVerified === true, "UNVERIFIED_CONNECTOR_READBACK", "connector effect requires exact readback");
    const receipt = await appendReceipt(this.receiptPath, { kind: "google.effect", scope: prepared.scope, operation: prepared.operation, executor, binding, resultHash: hashCanonical(result) }, { idempotencyKey });
    return Object.freeze({ result: immutable(result), receipt: receipt.record, replayed: receipt.replayed });
  }
}

export const GOOGLE_WORKSPACE_POLICY = POLICY;
