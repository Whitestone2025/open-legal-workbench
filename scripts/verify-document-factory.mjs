#!/usr/bin/env node
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { assertPackageConsistency, semanticHash } from "../runtime/documents/canonical-document.mjs";
import { renderDocument } from "../runtime/documents/document-factory.mjs";

const root = resolve(import.meta.dirname, "..");
const fixtureRoot = resolve(root, "fixtures", "synthetic", "documents");
const packageFixture = JSON.parse(await readFile(resolve(fixtureRoot, "package.json"), "utf8"));
const golden = JSON.parse(await readFile(resolve(fixtureRoot, "golden.json"), "utf8"));
const outputRoot = process.argv[2] ? resolve(process.argv[2]) : await mkdtemp(resolve(tmpdir(), "olw-document-canary-"));
const ephemeral = !process.argv[2];

try {
  const documents = await Promise.all(packageFixture.documents.map(async (name) => JSON.parse(await readFile(resolve(fixtureRoot, name), "utf8"))));
  assertPackageConsistency(documents, packageFixture.consistencyKeys);
  const manifests = [];
  for (const document of documents) {
    const manifest = await renderDocument(document, { outputDirectory: outputRoot, basename: document.documentId, visualQaDirectory: resolve(outputRoot, "qa", document.documentId) });
    const expected = golden.documents[document.documentId];
    assert.equal(manifest.semanticHash, expected.semanticHash);
    assert.equal(manifest.quality.pdf.pages, expected.pdfPages);
    assert.equal(manifest.quality.pdf.namedDestinations, expected.anchors);
    assert.equal(manifest.quality.pdf.pageReports.length, expected.pdfPages);
    assert.equal(manifest.quality.pdf.pageReports.every((page) => page.inspected && page.bytes > 1000 && page.textCharacters >= 20), true);
    assert.equal(manifest.quality.html.anchors, expected.anchors);
    assert.equal(manifest.quality.docx.anchors, expected.anchors);
    assert.equal(manifest.outputs.html.sha256, expected.htmlSha256);
    assert.equal(manifest.outputs.docx.sha256, expected.docxSha256);
    assert.equal(Object.values(manifest.outputs).every((output) => !output.path.includes("/") && !output.path.includes("\\")), true);
    assert.equal(manifest.quality.pdf.pageReports.every((page) => !page.image.includes("/") && !page.image.includes("\\")), true);
    assert.equal(semanticHash(document), expected.semanticHash);
    manifests.push(manifest);
  }
  const result = { schemaVersion: "1.0", verifier: "document-factory", outputRoot, documents: manifests.map((manifest) => ({ documentId: manifest.documentId, semanticHash: manifest.semanticHash, formats: Object.keys(manifest.outputs), pages: manifest.quality.pdf.pages, anchors: manifest.quality.pdf.namedDestinations, visualPagesInspected: manifest.quality.pdf.pageReports.length })), packageConsistency: true, privateAssetsUsed: 0, legalAuthorityBundled: 0, ok: true };
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
} finally {
  if (ephemeral) await rm(outputRoot, { recursive: true, force: true });
}
