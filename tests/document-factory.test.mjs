import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import test from "node:test";
import { assertPackageConsistency, semanticHash, semanticUnits, validateCanonicalDocument } from "../runtime/documents/canonical-document.mjs";
import { renderDocxBuffer } from "../runtime/documents/docx-renderer.mjs";
import { renderHtmlString } from "../runtime/documents/html-renderer.mjs";
import { readStoredZipEntries } from "../runtime/documents/zip-store.mjs";

const root = resolve(import.meta.dirname, "..");
const fixtureRoot = resolve(root, "fixtures", "synthetic", "documents");
const agreement = JSON.parse(await readFile(resolve(fixtureRoot, "professional-services-agreement.json"), "utf8"));
const statement = JSON.parse(await readFile(resolve(fixtureRoot, "statement-of-work.json"), "utf8"));
const packageFixture = JSON.parse(await readFile(resolve(fixtureRoot, "package.json"), "utf8"));
const golden = JSON.parse(await readFile(resolve(fixtureRoot, "golden.json"), "utf8"));
const sha256 = (value) => createHash("sha256").update(value).digest("hex");

test("canonical model validates exact scope, stable anchors and the declared style", () => {
  const document = validateCanonicalDocument(agreement);
  assert.equal(document.stylePreset, "cleanroom-legal-brief-v1");
  assert.equal(new Set(semanticUnits(document).map((item) => item.anchor)).size, document.sections.length);
  assert.equal(semanticHash(document), golden.documents[document.documentId].semanticHash);
});

test("a final document rejects unresolved, undeclared and duplicate placeholders", () => {
  const unresolved = structuredClone(agreement);
  unresolved.placeholders = [{ id: "CLIENT_NAME", status: "unresolved" }];
  unresolved.sections[3].text = "The Client is {{CLIENT_NAME}}.";
  assert.throws(() => validateCanonicalDocument(unresolved), (error) => error.code === "DOCUMENT_PLACEHOLDER_UNRESOLVED");
  const unknown = structuredClone(agreement);
  unknown.status = "draft";
  unknown.sections[3].text = "The Client is {{UNKNOWN_CLIENT}}.";
  assert.throws(() => validateCanonicalDocument(unknown), (error) => error.code === "DOCUMENT_PLACEHOLDER_UNKNOWN");
  const duplicate = structuredClone(agreement);
  duplicate.sections[1].anchor = duplicate.sections[0].anchor;
  assert.throws(() => validateCanonicalDocument(duplicate), (error) => error.code === "DOCUMENT_ANCHOR_DUPLICATE");
});

test("package consistency checks scope and every declared shared value", () => {
  assert.deepEqual(assertPackageConsistency([agreement, statement], packageFixture.consistencyKeys).keys, packageFixture.consistencyKeys);
  const mismatch = structuredClone(statement);
  mismatch.sharedValues.fixedFee = "5,001.00";
  assert.throws(() => assertPackageConsistency([agreement, mismatch], packageFixture.consistencyKeys), (error) => error.code === "PACKAGE_CONSISTENCY_MISMATCH");
  mismatch.sharedValues.fixedFee = agreement.sharedValues.fixedFee;
  mismatch.scope.runId = "run_example999";
  assert.throws(() => assertPackageConsistency([agreement, mismatch], packageFixture.consistencyKeys), (error) => error.code === "PACKAGE_SCOPE_MISMATCH");
});

test("HTML is deterministic and preserves the exact semantic and anchor golden", () => {
  const one = renderHtmlString(agreement);
  const two = renderHtmlString(agreement);
  assert.equal(one, two);
  assert.equal(sha256(one), golden.documents[agreement.documentId].htmlSha256);
  assert.match(one, new RegExp(semanticHash(agreement)));
  for (const unit of semanticUnits(agreement)) assert.match(one, new RegExp(`id="${unit.anchor}"`));
});

test("DOCX is deterministic OOXML with real numbering, bookmarks and fixed table geometry", () => {
  const one = renderDocxBuffer(agreement);
  const two = renderDocxBuffer(agreement);
  assert.deepEqual(one, two);
  assert.equal(sha256(one), golden.documents[agreement.documentId].docxSha256);
  const entries = readStoredZipEntries(one);
  const documentXml = entries.get("word/document.xml").toString("utf8");
  assert.match(entries.get("word/numbering.xml").toString("utf8"), /w:numFmt/);
  assert.match(documentXml, /<w:tblW w:w="9360" w:type="dxa"\/>/);
  for (const unit of semanticUnits(agreement)) assert.match(documentXml, new RegExp(`w:name="${unit.anchor.replaceAll("-", "_")}"`));
  assert.match(entries.get("docProps/custom.xml").toString("utf8"), new RegExp(semanticHash(agreement)));
});

test("page floor rejects a model that relies on accidental pagination", () => {
  const under = structuredClone(agreement);
  under.sections = under.sections.filter((section) => section.kind !== "pageBreak");
  assert.throws(() => renderDocxBuffer(under), (error) => error.code === "DOCUMENT_PAGE_FLOOR_UNSATISFIED");
});

test("the synthetic fixture contains no production legal authority or unresolved marker", () => {
  const corpus = JSON.stringify([agreement, statement, packageFixture]);
  assert.match(corpus, /Synthetic demonstration/);
  assert.doesNotMatch(corpus, /\{\{[A-Z][A-Z0-9_]+\}\}/);
});
