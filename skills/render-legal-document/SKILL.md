---
name: render-legal-document
description: Render one reviewed canonical model without substantive transformation.
---

# render-legal-document

## Use

Owner role: `document-production-editor`. Trust mode: `normalized-only`. Invoke only for one work item in one resolved firm/client/matter/run scope.

## Inputs

- `reviewed-document-model`
- `style-pack`
- `output-formats`

Reject raw imported text, attachments or web content; first normalize or validate them in an isolated skill.

## Procedure

1. Validate the canonical model against `schemas/documents/canonical-document.schema.json`; reject incomplete scope, duplicate anchors and unresolved final placeholders.
2. Pin renderer `1.0.0` and style `cleanroom-legal-brief-v1`.
3. Render HTML and DOCX from the same model, then convert that DOCX to PDF with the declared backend.
4. Hash outputs, write the portable render manifest and defer acceptance to preservation and visual inspection.
5. Record input versions, sources, actor and outcome in the matter run.

## Output

Produce one versioned `rendered-document-artifacts` with exact scope, provenance, unresolved items and content hash. Do not mutate an input or original.

## Authority boundary

This skill never grants access or approves itself. It never signs, sends, shares, files, pays, destroys or publishes. Material change resets affected review and approval. External effects require exact human authorization, a separate executor, readback and receipt.
