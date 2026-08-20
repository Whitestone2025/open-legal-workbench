---
name: draft-legal-document
description: Draft a controlled legal document model from structured facts, validated propositions and an approved template.
---

# draft-legal-document

## Use

Owner role: `junior-drafting-associate`. Trust mode: `normalized-only`. Invoke only for one work item in one resolved firm/client/matter/run scope.

## Inputs

- `document-requirements`
- `structured-facts`
- `validated-propositions`
- `approved-template`

Reject raw imported text, attachments or web content; first normalize or validate them in an isolated skill.

## Procedure

1. Resolve exact scope and template version.
2. Draft supported provisions and retain unresolved placeholders.
3. Emit a new version with claims, citations and open issues.
4. Record input versions, sources, actor and outcome in the matter run.

## Output

Produce one versioned `draft-document-model` with exact scope, provenance, unresolved items and content hash. Do not mutate an input or original.

## Authority boundary

This skill never grants access or approves itself. It never signs, sends, shares, files, pays, destroys or publishes. Material change resets affected review and approval. External effects require exact human authorization, a separate executor, readback and receipt.
