# Portable document factory

Open Legal Workbench renders a validated canonical document model to HTML, DOCX and PDF. It does not bundle a production legal form, legal authority, firm identity, private template, font file or brand asset.

## Canonical-first contract

One immutable model supplies every format. It identifies the exact firm, client, matter and run; the document and version; the language and lifecycle status; shared package values; explicit placeholders; a page floor; and ordered sections with stable anchors. The model is validated before rendering.

A `final` model fails closed when any declared placeholder remains unresolved, an unknown placeholder token appears, anchors repeat, the scope is incomplete, a section is malformed or the structural page plan is below its declared floor. Drafts may expose unresolved fields only as explicit `[UNRESOLVED: ID]` markers.

The semantic digest covers ordered anchors, section kinds, levels and resolved text. HTML stores it as metadata. DOCX stores it as a custom property and uses real OOXML bookmarks. PDF is converted from that DOCX and must expose every bookmark as a named destination. A render manifest records hashes, backends and QA evidence.

## Neutral design system

The independent `cleanroom-legal-brief-v1` preset uses US Letter, one-inch margins, 11 pt readable body text, restrained ink blue, warm paper, explicit hierarchy, real DOCX numbering and 9,360 DXA table geometry. It uses portable Liberation font names with normal system fallbacks and includes no font binary. No italic, decorative icon, shadow or private mark is required.

## Backends

- HTML: Node.js standard library and print CSS.
- DOCX: deterministic, independently implemented OOXML and a stored ZIP container; no absolute renderer path and no office library dependency.
- PDF: LibreOffice in a fresh temporary profile, launched headlessly from the DOCX. Set `OLW_SOFFICE` only when `soffice` is not on `PATH`.
- QA: Poppler `pdfinfo`, `pdftotext` and `pdftoppm`. Environment overrides are `OLW_PDFINFO`, `OLW_PDFTOTEXT` and `OLW_PDFTOPPM`.

LibreOffice and Poppler are explicit optional system dependencies for PDF production and visual QA. HTML and DOCX remain portable Node outputs without them. The factory never falls back silently to a different renderer.

## Quality gates

For every final render the verifier:

1. compares the semantic digest in all formats;
2. checks every HTML id, DOCX bookmark and PDF named destination;
3. extracts and matches every canonical text unit;
4. confirms real numbering and explicit DOCX table geometry;
5. enforces the PDF page floor;
6. rasterizes every PDF page to PNG;
7. records size, dimensions, hash and extracted-text density for every page;
8. compares deterministic HTML/DOCX and semantic PDF goldens.

The PNG review report proves coverage, not legal approval. A human must still inspect appearance and a qualified lawyer must approve substance.

## Commands

```bash
node scripts/olw-render.mjs --input fixtures/synthetic/documents/professional-services-agreement.json --output ./out
node scripts/verify-document-factory.mjs ./out/canary
```

The synthetic package contains an agreement and statement of work solely to test shared party, date, currency and fee consistency. It must not be treated as legal advice or a production template.
