import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, rm } from "node:fs/promises";
import { basename, resolve } from "node:path";
import { semanticHash, semanticUnits, validateCanonicalDocument } from "./canonical-document.mjs";
import { readStoredZipEntries } from "./zip-store.mjs";

function execute(command, args) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"] });
    const stdout = []; const stderr = [];
    child.stdout.on("data", (chunk) => stdout.push(chunk));
    child.stderr.on("data", (chunk) => stderr.push(chunk));
    child.on("error", reject);
    child.on("close", (code) => code === 0 ? resolvePromise({ stdout: Buffer.concat(stdout), stderr: Buffer.concat(stderr).toString("utf8") }) : reject(Object.assign(new Error(`${command} exited ${code}: ${Buffer.concat(stderr)}`), { code: "DOCUMENT_QA_BACKEND_FAILED" })));
  });
}

function normalized(value) {
  return String(value).replaceAll(/\s+/g, " ").trim();
}

function assertContainsUnits(text, units, format) {
  const haystack = normalized(text);
  const missing = [];
  for (const unit of units) {
    if (unit.kind === "pageBreak") continue;
    for (const value of unit.text.split("\n").map(normalized).filter(Boolean)) if (!haystack.includes(value)) missing.push({ anchor: unit.anchor, value });
  }
  if (missing.length) { const error = new Error(`${format} omitted ${missing.length} canonical text units`); error.code = "DOCUMENT_PRESERVATION_FAILED"; error.missing = missing; throw error; }
}

function pngInfo(buffer) {
  if (buffer.length < 24 || !buffer.subarray(1, 4).equals(Buffer.from("PNG"))) throw new Error("invalid PNG page render");
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20), bytes: buffer.length, sha256: createHash("sha256").update(buffer).digest("hex") };
}

export async function verifyHtmlArtifact(documentInput, htmlPath) {
  const document = validateCanonicalDocument(documentInput);
  const html = await readFile(htmlPath, "utf8");
  const units = semanticUnits(document);
  if (!html.includes(`name="olw-semantic-sha256" content="${semanticHash(document)}"`)) throw Object.assign(new Error("HTML semantic hash is missing"), { code: "DOCUMENT_PRESERVATION_FAILED" });
  for (const unit of units) if (!html.includes(`id="${unit.anchor}"`)) throw Object.assign(new Error(`HTML anchor ${unit.anchor} is missing`), { code: "DOCUMENT_ANCHOR_MISSING" });
  const plain = html.replaceAll(/<style>[\s\S]*?<\/style>/g, " ").replaceAll(/<[^>]+>/g, " ").replaceAll("&amp;", "&").replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&quot;", '"');
  assertContainsUnits(plain, units, "HTML");
  return { ok: true, format: "html", semanticHash: semanticHash(document), anchors: units.length };
}

export async function verifyDocxArtifact(documentInput, docxPath) {
  const document = validateCanonicalDocument(documentInput);
  const entries = readStoredZipEntries(await readFile(docxPath));
  for (const name of ["[Content_Types].xml", "word/document.xml", "word/styles.xml", "word/numbering.xml", "docProps/custom.xml"]) if (!entries.has(name)) throw Object.assign(new Error(`DOCX part ${name} is missing`), { code: "DOCUMENT_PRESERVATION_FAILED" });
  const body = entries.get("word/document.xml").toString("utf8");
  const custom = entries.get("docProps/custom.xml").toString("utf8");
  if (!custom.includes(semanticHash(document))) throw Object.assign(new Error("DOCX semantic hash is missing"), { code: "DOCUMENT_PRESERVATION_FAILED" });
  for (const unit of semanticUnits(document)) if (!body.includes(`w:name="${unit.anchor.replaceAll("-", "_")}"`)) throw Object.assign(new Error(`DOCX anchor ${unit.anchor} is missing`), { code: "DOCUMENT_ANCHOR_MISSING" });
  const plain = body.replaceAll(/<[^>]+>/g, " ").replaceAll("&amp;", "&").replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&quot;", '"').replaceAll("&apos;", "'");
  assertContainsUnits(plain, semanticUnits(document), "DOCX");
  if (!entries.get("word/numbering.xml").toString("utf8").includes("w:numFmt")) throw Object.assign(new Error("DOCX real numbering is missing"), { code: "DOCUMENT_PRESERVATION_FAILED" });
  if (body.includes("<w:tbl>") && !body.includes('<w:tblW w:w="9360" w:type="dxa"/>')) throw Object.assign(new Error("DOCX table geometry is not explicit"), { code: "DOCUMENT_PRESERVATION_FAILED" });
  return { ok: true, format: "docx", semanticHash: semanticHash(document), anchors: semanticUnits(document).length, parts: entries.size };
}

export async function inspectPdfArtifact(documentInput, pdfPath, outputDirectory, { pdfinfo = process.env.OLW_PDFINFO ?? "pdfinfo", pdftotext = process.env.OLW_PDFTOTEXT ?? "pdftotext", pdftoppm = process.env.OLW_PDFTOPPM ?? "pdftoppm" } = {}) {
  const document = validateCanonicalDocument(documentInput);
  const info = (await execute(pdfinfo, [resolve(pdfPath)])).stdout.toString("utf8");
  const pagesMatch = info.match(/^Pages:\s+(\d+)$/m);
  if (!pagesMatch) throw Object.assign(new Error("PDF page count is unavailable"), { code: "DOCUMENT_QA_FAILED" });
  const pages = Number(pagesMatch[1]);
  if (pages < document.minimumPages) throw Object.assign(new Error(`PDF has ${pages} pages below floor ${document.minimumPages}`), { code: "DOCUMENT_PAGE_FLOOR_UNSATISFIED" });
  const extracted = (await execute(pdftotext, ["-layout", resolve(pdfPath), "-"])).stdout.toString("utf8");
  assertContainsUnits(extracted, semanticUnits(document), "PDF");
  const destinations = (await execute(pdfinfo, ["-dests", resolve(pdfPath)])).stdout.toString("utf8");
  const missingDestinations = semanticUnits(document).filter((unit) => !destinations.includes(unit.anchor.replaceAll("-", "5F"))).map((unit) => unit.anchor);
  if (missingDestinations.length) { const error = new Error(`PDF omitted ${missingDestinations.length} named destinations`); error.code = "DOCUMENT_ANCHOR_MISSING"; error.missing = missingDestinations; throw error; }
  await mkdir(outputDirectory, { recursive: true });
  const prefix = resolve(outputDirectory, basename(pdfPath, ".pdf"));
  const generatedPrefix = `${basename(pdfPath, ".pdf")}-`;
  for (const name of await readdir(outputDirectory)) if (name.startsWith(generatedPrefix) && name.endsWith(".png")) await rm(resolve(outputDirectory, name));
  await execute(pdftoppm, ["-png", "-r", "120", resolve(pdfPath), prefix]);
  const pageReports = [];
  for (let page = 1; page <= pages; page += 1) {
    const path = `${prefix}-${page}.png`;
    const image = pngInfo(await readFile(path));
    const pageText = (await execute(pdftotext, ["-f", String(page), "-l", String(page), resolve(pdfPath), "-"])).stdout.toString("utf8");
    if (normalized(pageText).length < 20) throw Object.assign(new Error(`PDF page ${page} is visually suspect or blank`), { code: "DOCUMENT_VISUAL_QA_FAILED" });
    pageReports.push({ page, path, ...image, textCharacters: normalized(pageText).length, inspected: true });
  }
  return { ok: true, format: "pdf", semanticHash: semanticHash(document), pages, minimumPages: document.minimumPages, namedDestinations: semanticUnits(document).length, pageReports };
}
