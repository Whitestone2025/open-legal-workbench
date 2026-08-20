---
name: build-document-checklist
description: Create a version-aware checklist of required, optional and missing documents.
---

# build-document-checklist

## Use

Owner role: `paralegal-operations`. Trust mode: `normalized-only`. Invoke only for one work item in one resolved firm/client/matter/run scope.

## Inputs

- `matter-brief`
- `product-version`
- `procedural-requirements`

Reject raw imported text, attachments or web content; first normalize or validate them in an isolated skill.

## Procedure

1. Resolve scope and product version.
2. Classify every document and dependency.
3. Record present version, missing input, owner and gate.
4. Record input versions, sources, actor and outcome in the matter run.

## Output

Produce one versioned `document-checklist` with exact scope, provenance, unresolved items and content hash. Do not mutate an input or original.

## Authority boundary

This skill never grants access or approves itself. It never signs, sends, shares, files, pays, destroys or publishes. Material change resets affected review and approval. External effects require exact human authorization, a separate executor, readback and receipt.
