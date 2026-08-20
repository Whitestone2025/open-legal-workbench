import { writeFile } from "node:fs/promises";
import { resolveText, semanticHash, semanticUnits, validateCanonicalDocument } from "./canonical-document.mjs";
import { createStoredZip } from "./zip-store.mjs";

function xml(value) {
  return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");
}

function run(text, { bold = false, color = null, size = null } = {}) {
  const properties = `${bold ? "<w:b/>" : ""}${color ? `<w:color w:val="${color}"/>` : ""}${size ? `<w:sz w:val="${size}"/><w:szCs w:val="${size}"/>` : ""}`;
  return `<w:r>${properties ? `<w:rPr>${properties}</w:rPr>` : ""}<w:t xml:space="preserve">${xml(text)}</w:t></w:r>`;
}

function bookmark(anchor, id) {
  return { start: `<w:bookmarkStart w:id="${id}" w:name="${xml(anchor.replaceAll("-", "_"))}"/>`, end: `<w:bookmarkEnd w:id="${id}"/>` };
}

function paragraph(anchor, id, text, { style = null, before = null, after = 120, border = false } = {}) {
  const mark = bookmark(anchor, id);
  const spacing = `<w:spacing${before === null ? "" : ` w:before="${before}"`} w:after="${after}" w:line="264" w:lineRule="auto"/>`;
  const pPr = `<w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ""}${spacing}${border ? '<w:pBdr><w:left w:val="single" w:sz="18" w:space="8" w:color="1B365D"/></w:pBdr>' : ""}</w:pPr>`;
  return `<w:p>${pPr}${mark.start}${run(text)}${mark.end}</w:p>`;
}

function list(anchor, id, items, ordered, placeholders) {
  return items.map((item, index) => {
    const mark = bookmark(index === 0 ? anchor : `${anchor}_${index + 1}`, id + index);
    return `<w:p><w:pPr><w:pStyle w:val="ListParagraph"/><w:numPr><w:ilvl w:val="0"/><w:numId w:val="${ordered ? 1 : 2}"/></w:numPr><w:spacing w:after="80" w:line="264" w:lineRule="auto"/></w:pPr>${mark.start}${run(resolveText(item, placeholders))}${mark.end}</w:p>`;
  }).join("");
}

function table(anchor, id, columns, rows, placeholders) {
  const count = columns.length;
  const width = Math.floor(9360 / count);
  const mark = bookmark(anchor, id);
  const cell = (value, header = false) => `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/><w:tcMar><w:top w:w="80" w:type="dxa"/><w:start w:w="120" w:type="dxa"/><w:bottom w:w="80" w:type="dxa"/><w:end w:w="120" w:type="dxa"/></w:tcMar>${header ? '<w:shd w:fill="ECEFF3"/>' : ""}</w:tcPr><w:p><w:pPr><w:spacing w:after="0"/></w:pPr>${run(resolveText(value, placeholders), { bold: header, color: header ? "1B365D" : null, size: 19 })}</w:p></w:tc>`;
  return `<w:p>${mark.start}${mark.end}</w:p><w:tbl><w:tblPr><w:tblW w:w="9360" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders><w:bottom w:val="single" w:sz="4" w:color="DFDCD2"/><w:insideH w:val="single" w:sz="4" w:color="DFDCD2"/></w:tblBorders></w:tblPr><w:tblGrid>${columns.map(() => `<w:gridCol w:w="${width}"/>`).join("")}</w:tblGrid><w:tr>${columns.map((item) => cell(item, true)).join("")}</w:tr>${rows.map((row) => `<w:tr>${row.map((item) => cell(item)).join("")}</w:tr>`).join("")}</w:tbl>`;
}

function signatures(anchor, id, signers, placeholders) {
  const width = Math.floor(9360 / signers.length);
  const mark = bookmark(anchor, id);
  return `<w:p><w:pPr><w:spacing w:before="360" w:after="0"/></w:pPr>${mark.start}${mark.end}</w:p><w:tbl><w:tblPr><w:tblW w:w="9360" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblCellMar><w:start w:w="180" w:type="dxa"/><w:end w:w="180" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${signers.map(() => `<w:gridCol w:w="${width}"/>`).join("")}</w:tblGrid><w:tr>${signers.map((signer) => `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/></w:tcPr><w:p><w:pPr><w:spacing w:after="80"/><w:pBdr><w:top w:val="single" w:sz="6" w:color="171716"/></w:pBdr></w:pPr>${run(resolveText(signer, placeholders), { bold: true })}</w:p><w:p>${run("Authorized signature · Date", { color: "68665F", size: 17 })}</w:p></w:tc>`).join("")}</w:tr></w:tbl>`;
}

function sectionXml(section, index, placeholders) {
  const id = (index + 1) * 20;
  if (section.kind === "heading") return paragraph(section.anchor, id, resolveText(section.text, placeholders), { style: `Heading${section.level}`, before: section.level === 1 ? 280 : 220, after: section.level === 1 ? 160 : 120, border: section.level === 1 });
  if (section.kind === "paragraph") return paragraph(section.anchor, id, resolveText(section.text, placeholders));
  if (section.kind === "callout") return paragraph(section.anchor, id, resolveText(section.text, placeholders), { style: "Callout", before: 120, after: 120, border: true });
  if (section.kind === "pageBreak") { const mark = bookmark(section.anchor, id); return `<w:p>${mark.start}<w:r><w:br w:type="page"/></w:r>${mark.end}</w:p>`; }
  if (section.kind === "list") return list(section.anchor, id, section.items, section.ordered, placeholders);
  if (section.kind === "table") return table(section.anchor, id, section.columns, section.rows, placeholders);
  if (section.kind === "signature") return signatures(section.anchor, id, section.signers, placeholders);
  throw new Error(`unsupported section ${section.kind}`);
}

const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Liberation Serif" w:hAnsi="Liberation Serif" w:eastAsia="Liberation Serif"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:color w:val="171716"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:keepLines/><w:spacing w:before="320" w:after="160"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:rFonts w:ascii="Liberation Sans" w:hAnsi="Liberation Sans"/><w:b/><w:color w:val="171716"/><w:sz w:val="32"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="220" w:after="120"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:rFonts w:ascii="Liberation Sans" w:hAnsi="Liberation Sans"/><w:b/><w:sz w:val="26"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="160" w:after="80"/><w:outlineLvl w:val="2"/></w:pPr><w:rPr><w:rFonts w:ascii="Liberation Sans" w:hAnsi="Liberation Sans"/><w:b/><w:sz w:val="24"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/><w:basedOn w:val="Normal"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:style><w:style w:type="paragraph" w:styleId="Callout"><w:name w:val="Callout"/><w:basedOn w:val="Normal"/><w:pPr><w:shd w:fill="FCFBF7"/><w:ind w:left="180" w:right="180"/></w:pPr><w:rPr><w:color w:val="3D3D3A"/></w:rPr></w:style></w:styles>`;

const numbering = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="singleLevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/><w:lvlJc w:val="left"/><w:pPr><w:tabs><w:tab w:val="num" w:pos="720"/></w:tabs><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum><w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="singleLevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:lvlJc w:val="left"/><w:pPr><w:tabs><w:tab w:val="num" w:pos="720"/></w:tabs><w:ind w:left="720" w:hanging="360"/></w:pPr><w:rPr><w:color w:val="1B365D"/></w:rPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num><w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num></w:numbering>`;

export function renderDocxBuffer(input) {
  const document = validateCanonicalDocument(input);
  const structuralPages = 1 + document.sections.filter((section) => section.kind === "pageBreak").length;
  if (structuralPages < document.minimumPages) { const error = new Error(`document defines ${structuralPages} structural pages below floor ${document.minimumPages}`); error.code = "DOCUMENT_PAGE_FLOOR_UNSATISFIED"; throw error; }
  const placeholders = new Map(document.placeholders.map((item) => [item.id, item]));
  const body = document.sections.map((section, index) => sectionXml(section, index, placeholders)).join("");
  const created = `${document.asOf ?? "2000-01-01"}T00:00:00Z`;
  const hash = semanticHash(document);
  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>${body}<w:sectPr><w:footerReference w:type="default" r:id="rId3"/><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const footer = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="0"/></w:pPr>${run(document.title, { color: "68665F", size: 18 })}<w:r><w:t xml:space="preserve"> · </w:t></w:r><w:fldSimple w:instr="PAGE"><w:r><w:rPr><w:color w:val="68665F"/><w:sz w:val="18"/></w:rPr><w:t>1</w:t></w:r></w:fldSimple></w:p></w:ftr>`;
  const anchorMap = semanticUnits(document).map((unit) => `${unit.anchor}=${unit.anchor.replaceAll("-", "_")}`).join(";");
  const entries = [
    { name: "[Content_Types].xml", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/><Override PartName="/docProps/custom.xml" ContentType="application/vnd.openxmlformats-officedocument.custom-properties+xml"/></Types>` },
    { name: "_rels/.rels", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/><Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/custom-properties" Target="docProps/custom.xml"/></Relationships>` },
    { name: "word/_rels/document.xml.rels", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/></Relationships>` },
    { name: "word/document.xml", data: documentXml }, { name: "word/styles.xml", data: styles }, { name: "word/numbering.xml", data: numbering }, { name: "word/footer1.xml", data: footer },
    { name: "docProps/core.xml", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xml(document.title)}</dc:title><dc:creator>Open Legal Workbench</dc:creator><dc:description>${xml(document.subtitle ?? "")}</dc:description><cp:keywords>${xml(document.documentId)},${xml(document.versionId)}</cp:keywords><dcterms:created xsi:type="dcterms:W3CDTF">${created}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${created}</dcterms:modified></cp:coreProperties>` },
    { name: "docProps/app.xml", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Open Legal Workbench</Application><AppVersion>0.1</AppVersion><Pages>${structuralPages}</Pages></Properties>` },
    { name: "docProps/custom.xml", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/custom-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"><property fmtid="{D5CDD505-2E9C-101B-9397-08002B2CF9AE}" pid="2" name="OLWSemanticSHA256"><vt:lpwstr>${hash}</vt:lpwstr></property><property fmtid="{D5CDD505-2E9C-101B-9397-08002B2CF9AE}" pid="3" name="OLWAnchorMap"><vt:lpwstr>${xml(anchorMap)}</vt:lpwstr></property></Properties>` }
  ];
  return createStoredZip(entries);
}

export async function renderDocx(input, outputPath) {
  const document = validateCanonicalDocument(input);
  const buffer = renderDocxBuffer(document);
  await writeFile(outputPath, buffer, { mode: 0o600 });
  return { format: "docx", path: outputPath, semanticHash: semanticHash(document), anchors: semanticUnits(document).map((item) => item.anchor), bytes: buffer.length };
}
