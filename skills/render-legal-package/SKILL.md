---
name: render-legal-package
description: Render reviewed document models with pinned style and renderer versions.
---

# render-legal-package

## Use

Owner role: `document-production-editor`. Trust mode: `normalized-only`. Invoke only for one work item in one resolved firm/client/matter/run scope.

## Inputs

- `reviewed-document-models`
- `package-graph`
- `style-pack`
- `render-profile`

Reject raw imported text, attachments or web content; first normalize or validate them in an isolated skill.

## Procedure

1. Verify every model passed review.
2. Render deterministically and hash outputs.
3. Emit manifest and defer acceptance to visual inspection.
4. Record input versions, sources, actor and outcome in the matter run.

## Output

Produce one versioned `rendered-package` with exact scope, provenance, unresolved items and content hash. Do not mutate an input or original.

## Authority boundary

This skill never grants access or approves itself. It never signs, sends, shares, files, pays, destroys or publishes. Material change resets affected review and approval. External effects require exact human authorization, a separate executor, readback and receipt.
