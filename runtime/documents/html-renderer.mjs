import { atomicWriteFile } from "../profile/profile-state.mjs";
import { resolveText, semanticHash, semanticUnits, validateCanonicalDocument } from "./canonical-document.mjs";

function escape(value) {
  return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

function sectionHtml(section, placeholders) {
  const text = (value) => escape(resolveText(value, placeholders));
  const anchor = escape(section.anchor);
  if (section.kind === "heading") return `<h${section.level} id="${anchor}">${text(section.text)}</h${section.level}>`;
  if (section.kind === "paragraph") return `<p id="${anchor}">${text(section.text)}</p>`;
  if (section.kind === "callout") return `<aside id="${anchor}" class="callout">${text(section.text)}</aside>`;
  if (section.kind === "pageBreak") return `<div id="${anchor}" class="page-break" aria-hidden="true"></div>`;
  if (section.kind === "list") return `<${section.ordered ? "ol" : "ul"} id="${anchor}">${section.items.map((item) => `<li>${text(item)}</li>`).join("")}</${section.ordered ? "ol" : "ul"}>`;
  if (section.kind === "table") return `<table id="${anchor}"><thead><tr>${section.columns.map((item) => `<th>${text(item)}</th>`).join("")}</tr></thead><tbody>${section.rows.map((row) => `<tr>${row.map((item) => `<td>${text(item)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  if (section.kind === "signature") return `<section id="${anchor}" class="signatures">${section.signers.map((item) => `<div><span class="line"></span><strong>${text(item)}</strong><small>Authorized signature · Date</small></div>`).join("")}</section>`;
  throw new Error(`unsupported section ${section.kind}`);
}

export function renderHtmlString(input) {
  const document = validateCanonicalDocument(input);
  const hash = semanticHash(document);
  const placeholders = new Map(document.placeholders.map((item) => [item.id, item]));
  const sections = document.sections.map((section) => sectionHtml(section, placeholders)).join("\n");
  const subtitle = document.subtitle ? `<p class="subtitle">${escape(document.subtitle)}</p>` : "";
  return `<!doctype html>
<html lang="${escape(document.language)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(document.title)}</title><meta name="generator" content="Open Legal Workbench"><meta name="olw-document-id" content="${escape(document.documentId)}"><meta name="olw-version-id" content="${escape(document.versionId)}"><meta name="olw-semantic-sha256" content="${hash}">
<style>
@page{size:Letter;margin:1in;background:#F7F5EF;@bottom-center{content:counter(page) " · ${escape(document.title)}";font:9pt "Liberation Serif",Georgia,serif;color:#68665F}}
*{box-sizing:border-box}html,body{background:#F7F5EF}body{max-width:8.5in;margin:0 auto;padding:1in;color:#171716;font:11pt/1.5 "Liberation Serif",Georgia,"Times New Roman",serif;widows:2;orphans:2}header{border-top:3pt solid #1B365D;padding-top:16pt;margin-bottom:22pt}header .eyebrow{color:#1B365D;font:9pt "Liberation Sans",Arial,sans-serif;letter-spacing:1.1pt;text-transform:uppercase}h1,h2,h3{font-family:"Liberation Sans",Arial,sans-serif;font-weight:600;break-after:avoid;color:#171716}h1{font-size:22pt;line-height:1.15;margin:0 0 12pt;border-left:3pt solid #1B365D;padding-left:10pt}h2{font-size:14pt;margin:18pt 0 7pt}h3{font-size:12pt;margin:14pt 0 6pt}.subtitle{color:#68665F;font-size:10pt;margin:0}p{margin:0 0 9pt}ol,ul{margin:6pt 0 11pt;padding-left:24pt}li{margin-bottom:4pt}li::marker{color:#1B365D}table{width:100%;border-collapse:collapse;table-layout:fixed;margin:12pt 0;break-inside:avoid;font-size:9.5pt}th,td{text-align:left;vertical-align:top;padding:7pt;border-bottom:.6pt solid #DFDCD2;overflow-wrap:anywhere}th{background:#ECEFF3;color:#1B365D;font-family:"Liberation Sans",Arial,sans-serif}.callout{margin:12pt 0;padding:10pt 14pt;border-left:3pt solid #1B365D;background:#FCFBF7;break-inside:avoid}.page-break{break-before:page}.signatures{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:28pt;margin-top:42pt;break-inside:avoid}.signatures>div{display:flex;flex-direction:column;gap:5pt}.signatures .line{border-top:1pt solid #171716}.signatures small{color:#68665F;font-size:8.5pt}@media screen{body{box-shadow:0 0 0 1px #DFDCD2;min-height:11in}}
</style></head><body><header><div class="eyebrow">${escape(document.status)} · ${escape(document.asOf ?? "undated")} · ${escape(document.scope.matterId)}</div>${subtitle}</header>${sections}</body></html>\n`;
}

export async function renderHtml(input, outputPath) {
  const document = validateCanonicalDocument(input);
  const html = renderHtmlString(document);
  await atomicWriteFile(outputPath, html);
  return { format: "html", path: outputPath, semanticHash: semanticHash(document), anchors: semanticUnits(document).map((item) => item.anchor), bytes: Buffer.byteLength(html) };
}
