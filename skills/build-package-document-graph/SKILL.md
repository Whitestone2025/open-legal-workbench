---
name: build-package-document-graph
description: Define package documents and their data, clause and version dependencies.
---

# build-package-document-graph

## Use

Owner role: `legal-intelligence-specialist`. Trust mode: `normalized-only`. Invoke only for one work item in one resolved firm/client/matter/run scope.

## Inputs

- `product-version`
- `clause-coverage-matrix`
- `document-checklist`

Reject raw imported text, attachments or web content; first normalize or validate them in an isolated skill.

## Procedure

1. Create one node per document.
2. Create typed dependency edges.
3. Identify synchronization rules and package gates.
4. Record input versions, sources, actor and outcome in the matter run.

## Output

Produce one versioned `package-document-graph` with exact scope, provenance, unresolved items and content hash. Do not mutate an input or original.

## Authority boundary

This skill never grants access or approves itself. It never signs, sends, shares, files, pays, destroys or publishes. Material change resets affected review and approval. External effects require exact human authorization, a separate executor, readback and receipt.
