---
name: check-cross-document-consistency
description: Compare a package for inconsistent parties, dates, amounts, terms and obligations.
---

# check-cross-document-consistency

## Use

Owner role: `document-production-editor`. Trust mode: `normalized-only`. Invoke only for one work item in one resolved firm/client/matter/run scope.

## Inputs

- `rendered-package`
- `canonical-document-models`
- `consistency-rules`

Reject raw imported text, attachments or web content; first normalize or validate them in an isolated skill.

## Procedure

1. Extract declared shared fields.
2. Compare values and constraints across documents.
3. Report exact locations and block material conflicts.
4. Record input versions, sources, actor and outcome in the matter run.

## Output

Produce one versioned `cross-document-consistency-report` with exact scope, provenance, unresolved items and content hash. Do not mutate an input or original.

## Authority boundary

This skill never grants access or approves itself. It never signs, sends, shares, files, pays, destroys or publishes. Material change resets affected review and approval. External effects require exact human authorization, a separate executor, readback and receipt.
