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

1. Validate model, renderer and style versions.
2. Render formats in an isolated workspace.
3. Hash outputs and record provenance and warnings.
4. Record input versions, sources, actor and outcome in the matter run.

## Output

Produce one versioned `rendered-document-artifacts` with exact scope, provenance, unresolved items and content hash. Do not mutate an input or original.

## Authority boundary

This skill never grants access or approves itself. It never signs, sends, shares, files, pays, destroys or publishes. Material change resets affected review and approval. External effects require exact human authorization, a separate executor, readback and receipt.
