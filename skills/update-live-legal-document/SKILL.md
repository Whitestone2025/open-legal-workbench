---
name: update-live-legal-document
description: Create a new controlled version from an explicit change request.
---

# update-live-legal-document

## Use

Owner role: `junior-drafting-associate`. Trust mode: `normalized-only`. Invoke only for one work item in one resolved firm/client/matter/run scope.

## Inputs

- `current-document-version`
- `approved-change-request`
- `validated-inputs`

Reject raw imported text, attachments or web content; first normalize or validate them in an isolated skill.

## Procedure

1. Pin the current version and classify materiality.
2. Apply only authorized changes.
3. Create version, diff summary and reset affected reviews.
4. Record input versions, sources, actor and outcome in the matter run.

## Output

Produce one versioned `updated-document-version` with exact scope, provenance, unresolved items and content hash. Do not mutate an input or original.

## Authority boundary

This skill never grants access or approves itself. It never signs, sends, shares, files, pays, destroys or publishes. Material change resets affected review and approval. External effects require exact human authorization, a separate executor, readback and receipt.
