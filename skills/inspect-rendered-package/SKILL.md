---
name: inspect-rendered-package
description: Inspect every rendered page and package boundary for visual and operational defects.
---

# inspect-rendered-package

## Use

Owner role: `document-production-editor`. Trust mode: `normalized-only`. Invoke only for one work item in one resolved firm/client/matter/run scope.

## Inputs

- `rendered-artifacts`
- `render-manifest`
- `inspection-profile`

Reject raw imported text, attachments or web content; first normalize or validate them in an isolated skill.

## Procedure

1. Open every page at inspection resolution.
2. Check clipping, overflow, blank pages, hierarchy and signature areas.
3. Record page evidence and severity.
4. Record input versions, sources, actor and outcome in the matter run.

## Output

Produce one versioned `visual-qa-report` with exact scope, provenance, unresolved items and content hash. Do not mutate an input or original.

## Authority boundary

This skill never grants access or approves itself. It never signs, sends, shares, files, pays, destroys or publishes. Material change resets affected review and approval. External effects require exact human authorization, a separate executor, readback and receipt.
