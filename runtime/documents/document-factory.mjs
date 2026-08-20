import { createHash } from "node:crypto";
import { mkdir, readFile } from "node:fs/promises";
import { basename, resolve } from "node:path";
import { atomicWriteFile } from "../profile/profile-state.mjs";
import { semanticHash, validateCanonicalDocument } from "./canonical-document.mjs";
import { renderDocx } from "./docx-renderer.mjs";
import { renderHtml } from "./html-renderer.mjs";
import { renderPdfFromDocx } from "./pdf-renderer.mjs";
import { inspectPdfArtifact, verifyDocxArtifact, verifyHtmlArtifact } from "./quality.mjs";

function sha256(bytes) { return createHash("sha256").update(bytes).digest("hex"); }

export async function renderDocument(input, { outputDirectory, basename: requestedBasename = null, visualQaDirectory = null } = {}) {
  const document = validateCanonicalDocument(input);
  if (!outputDirectory) throw new Error("outputDirectory is required");
  await mkdir(outputDirectory, { recursive: true });
  const stem = requestedBasename ?? document.documentId;
  if (!/^[a-z0-9][a-z0-9._-]{2,79}$/i.test(stem)) throw new Error("invalid output basename");
  const paths = { html: resolve(outputDirectory, `${stem}.html`), docx: resolve(outputDirectory, `${stem}.docx`), pdf: resolve(outputDirectory, `${stem}.pdf`), manifest: resolve(outputDirectory, `${stem}.render.json`) };
  const html = await renderHtml(document, paths.html);
  const docx = await renderDocx(document, paths.docx);
  const pdf = await renderPdfFromDocx(paths.docx, paths.pdf);
  const qaDirectory = visualQaDirectory ?? resolve(outputDirectory, ".qa", stem);
  const quality = { html: await verifyHtmlArtifact(document, paths.html), docx: await verifyDocxArtifact(document, paths.docx), pdf: await inspectPdfArtifact(document, paths.pdf, qaDirectory) };
  const outputs = {};
  for (const format of ["html", "docx", "pdf"]) { const bytes = await readFile(paths[format]); outputs[format] = { path: basename(paths[format]), bytes: bytes.length, sha256: sha256(bytes) }; }
  quality.pdf.pageReports = quality.pdf.pageReports.map(({ path, ...page }) => ({ ...page, image: basename(path) }));
  const manifest = { schemaVersion: "1.0", rendererVersion: "1.0.0", documentId: document.documentId, versionId: document.versionId, scope: document.scope, status: document.status, stylePreset: document.stylePreset, semanticHash: semanticHash(document), backend: { html: "node-stdlib", docx: "node-stdlib-ooxml", pdf: pdf.backend }, outputs, quality, ok: true };
  await atomicWriteFile(paths.manifest, `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
}

export async function renderDocumentFile(inputPath, options) {
  const input = JSON.parse(await readFile(resolve(inputPath), "utf8"));
  return renderDocument(input, { ...options, basename: options?.basename ?? basename(inputPath, ".json") });
}
