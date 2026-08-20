---
name: build-clause-coverage-matrix
description: Map document requirements and risks to clauses, evidence and decisions.
---

# build-clause-coverage-matrix

## Use

Owner role: `legal-intelligence-specialist`. Trust mode: `normalized-only`. Invoke only for one work item in one resolved firm/client/matter/run scope.

## Inputs

- `document-requirements`
- `issue-map`
- `product-version`

Reject raw imported text, attachments or web content; first normalize or validate them in an isolated skill.

## Procedure

1. Assign each requirement a stable identifier.
2. Map identifiers to clause purpose, source and status.
3. Expose gaps, overlaps, dependencies and lawyer decisions.
4. Record input versions, sources, actor and outcome in the matter run.

## Output

Produce one versioned `clause-coverage-matrix` with exact scope, provenance, unresolved items and content hash. Do not mutate an input or original.

## Authority boundary

This skill never grants access or approves itself. It never signs, sends, shares, files, pays, destroys or publishes. Material change resets affected review and approval. External effects require exact human authorization, a separate executor, readback and receipt.
