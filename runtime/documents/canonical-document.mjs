import { createHash } from "node:crypto";
import { immutable } from "../core/canonical-json.mjs";

const ID = /^(doc|ver)_[a-z0-9]{6,64}$/;
const SCOPE = { firmId: /^frm_[a-z0-9]{6,64}$/, clientId: /^cli_[a-z0-9]{6,64}$/, matterId: /^mat_[a-z0-9]{6,64}$/, runId: /^run_[a-z0-9]{6,64}$/ };
const ANCHOR = /^[a-z][a-z0-9-]{2,79}$/;
const PLACEHOLDER = /\{\{([A-Z][A-Z0-9_]{2,63})\}\}/g;
const KINDS = new Set(["heading", "paragraph", "list", "table", "callout", "signature", "pageBreak"]);

function fail(code, message) {
  const error = new Error(message);
  error.code = code;
  throw error;
}

function assert(condition, code, message) {
  if (!condition) fail(code, message);
}

function stringsFor(section) {
  return [section.text, ...(section.items ?? []), ...(section.columns ?? []), ...(section.rows ?? []).flat(), ...(section.signers ?? [])].filter((value) => typeof value === "string");
}

export function resolveText(text, placeholders) {
  return String(text ?? "").replace(PLACEHOLDER, (_, id) => {
    const placeholder = placeholders.get(id);
    if (!placeholder || placeholder.status !== "resolved") return `[UNRESOLVED: ${id}]`;
    return String(placeholder.value ?? "");
  });
}

export function validateCanonicalDocument(input) {
  assert(input && typeof input === "object" && !Array.isArray(input), "DOCUMENT_INVALID", "document must be an object");
  assert(input.schemaVersion === "1.0", "DOCUMENT_INVALID", "unsupported document schemaVersion");
  assert(ID.test(input.documentId ?? "") && input.documentId.startsWith("doc_"), "DOCUMENT_INVALID", "invalid documentId");
  assert(ID.test(input.versionId ?? "") && input.versionId.startsWith("ver_"), "DOCUMENT_INVALID", "invalid versionId");
  assert(input.scope && Object.keys(SCOPE).every((key) => SCOPE[key].test(input.scope[key] ?? "")), "DOCUMENT_SCOPE_INVALID", "exact firm/client/matter/run scope is required");
  assert(typeof input.title === "string" && input.title.trim(), "DOCUMENT_INVALID", "title is required");
  assert(/^[a-z]{2}(?:-[A-Z]{2})?$/.test(input.language ?? ""), "DOCUMENT_INVALID", "invalid language");
  assert(["draft", "review", "final"].includes(input.status), "DOCUMENT_INVALID", "invalid status");
  assert(input.stylePreset === "cleanroom-legal-brief-v1", "DOCUMENT_STYLE_INVALID", "unsupported style preset");
  assert(Number.isInteger(input.minimumPages) && input.minimumPages >= 1 && input.minimumPages <= 200, "DOCUMENT_INVALID", "minimumPages must be between 1 and 200");
  assert(input.sharedValues && typeof input.sharedValues === "object" && !Array.isArray(input.sharedValues), "DOCUMENT_INVALID", "sharedValues must be an object");
  assert(Array.isArray(input.placeholders), "DOCUMENT_INVALID", "placeholders must be an array");
  const placeholders = new Map();
  for (const item of input.placeholders) {
    assert(/^[A-Z][A-Z0-9_]{2,63}$/.test(item?.id ?? ""), "DOCUMENT_PLACEHOLDER_INVALID", "invalid placeholder id");
    assert(!placeholders.has(item.id), "DOCUMENT_PLACEHOLDER_INVALID", `duplicate placeholder ${item.id}`);
    assert(["resolved", "unresolved"].includes(item.status), "DOCUMENT_PLACEHOLDER_INVALID", `invalid status for ${item.id}`);
    if (item.status === "resolved") assert(Object.hasOwn(item, "value"), "DOCUMENT_PLACEHOLDER_INVALID", `resolved placeholder ${item.id} needs a value`);
    placeholders.set(item.id, item);
  }
  assert(Array.isArray(input.sections) && input.sections.length > 0, "DOCUMENT_INVALID", "sections must be non-empty");
  const anchors = new Set();
  const referenced = new Set();
  for (const section of input.sections) {
    assert(ANCHOR.test(section?.anchor ?? ""), "DOCUMENT_ANCHOR_INVALID", `invalid anchor ${section?.anchor ?? ""}`);
    assert(!anchors.has(section.anchor), "DOCUMENT_ANCHOR_DUPLICATE", `duplicate anchor ${section.anchor}`);
    anchors.add(section.anchor);
    assert(KINDS.has(section.kind), "DOCUMENT_SECTION_INVALID", `invalid section kind ${section.kind}`);
    if (section.kind === "heading") assert(Number.isInteger(section.level) && section.level >= 1 && section.level <= 3 && typeof section.text === "string", "DOCUMENT_SECTION_INVALID", `invalid heading ${section.anchor}`);
    if (["paragraph", "callout"].includes(section.kind)) assert(typeof section.text === "string", "DOCUMENT_SECTION_INVALID", `text is required for ${section.anchor}`);
    if (section.kind === "list") assert(Array.isArray(section.items) && section.items.length > 0 && section.items.every((item) => typeof item === "string"), "DOCUMENT_SECTION_INVALID", `items are required for ${section.anchor}`);
    if (section.kind === "table") assert(Array.isArray(section.columns) && section.columns.length > 0 && Array.isArray(section.rows) && section.rows.every((row) => Array.isArray(row) && row.length === section.columns.length && row.every((cell) => typeof cell === "string")), "DOCUMENT_SECTION_INVALID", `invalid table ${section.anchor}`);
    if (section.kind === "signature") assert(Array.isArray(section.signers) && section.signers.length > 0 && section.signers.every((item) => typeof item === "string"), "DOCUMENT_SECTION_INVALID", `signers are required for ${section.anchor}`);
    for (const text of stringsFor(section)) for (const match of text.matchAll(PLACEHOLDER)) referenced.add(match[1]);
  }
  for (const id of referenced) assert(placeholders.has(id), "DOCUMENT_PLACEHOLDER_UNKNOWN", `placeholder ${id} is not declared`);
  if (input.status === "final") {
    for (const id of referenced) assert(placeholders.get(id).status === "resolved", "DOCUMENT_PLACEHOLDER_UNRESOLVED", `final document has unresolved placeholder ${id}`);
    for (const item of placeholders.values()) assert(item.status === "resolved", "DOCUMENT_PLACEHOLDER_UNRESOLVED", `final document has unresolved placeholder ${item.id}`);
  }
  return immutable(input);
}

export function semanticUnits(input) {
  const document = validateCanonicalDocument(input);
  const placeholders = new Map(document.placeholders.map((item) => [item.id, item]));
  return document.sections.map((section) => ({
    anchor: section.anchor,
    kind: section.kind,
    level: section.level ?? null,
    text: stringsFor(section).map((text) => resolveText(text, placeholders)).join("\n")
  }));
}

export function semanticHash(input) {
  return createHash("sha256").update(JSON.stringify(semanticUnits(input))).digest("hex");
}

export function assertPackageConsistency(documents, keys) {
  assert(Array.isArray(documents) && documents.length > 0, "PACKAGE_INVALID", "documents are required");
  assert(Array.isArray(keys) && keys.length > 0, "PACKAGE_INVALID", "consistency keys are required");
  const validated = documents.map(validateCanonicalDocument);
  const baseline = validated[0];
  for (const document of validated.slice(1)) {
    assert(JSON.stringify(document.scope) === JSON.stringify(baseline.scope), "PACKAGE_SCOPE_MISMATCH", `${document.documentId} uses a different scope`);
    for (const key of keys) assert(Object.hasOwn(baseline.sharedValues, key) && Object.hasOwn(document.sharedValues, key) && Object.is(document.sharedValues[key], baseline.sharedValues[key]), "PACKAGE_CONSISTENCY_MISMATCH", `${key} differs in ${document.documentId}`);
  }
  return { ok: true, documentIds: validated.map((item) => item.documentId), keys: [...keys] };
}
