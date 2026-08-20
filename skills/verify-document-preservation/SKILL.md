---
name: verify-document-preservation
description: Verify rendering preserved required content, anchors and semantic structure.
---

# verify-document-preservation

## Use

Owner role: `document-production-editor`. Trust mode: `normalized-only`. Invoke only for one work item in one resolved firm/client/matter/run scope.

## Inputs

- `canonical-document-model`
- `rendered-artifact`
- `preservation-rules`

Reject raw imported text, attachments or web content; first normalize or validate them in an isolated skill.

## Procedure

1. Recompute the canonical semantic digest and compare it with the render manifest.
2. Verify every HTML id, DOCX bookmark and PDF named destination.
3. Extract and compare every canonical text unit across all three formats.
4. Check placeholders, real numbering, explicit table geometry and the page floor.
5. Fail on loss, substitution, truncation, untracked addition or silent backend fallback.
6. Record input versions, sources, actor and outcome in the matter run.

## Output

Produce one versioned `preservation-report` with exact scope, provenance, unresolved items and content hash. Do not mutate an input or original.

## Authority boundary

This skill never grants access or approves itself. It never signs, sends, shares, files, pays, destroys or publishes. Material change resets affected review and approval. External effects require exact human authorization, a separate executor, readback and receipt.
