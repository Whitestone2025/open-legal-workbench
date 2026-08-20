---
name: generate-legal-package
description: Coordinate creation of documents in an approved package graph without bypassing gates.
---

# generate-legal-package

## Use

Owner role: `junior-drafting-associate`. Trust mode: `normalized-only`. Invoke only for one work item in one resolved firm/client/matter/run scope.

## Inputs

- `approved-package-graph`
- `matter-brief`
- `validated-authorities`
- `templates`

Reject raw imported text, attachments or web content; first normalize or validate them in an isolated skill.

## Procedure

1. Create a run and pin dependencies.
2. Invoke drafting per graph node and record versions.
3. Stop at missing input or review gate and report status.
4. Record input versions, sources, actor and outcome in the matter run.

## Output

Produce one versioned `candidate-legal-package` with exact scope, provenance, unresolved items and content hash. Do not mutate an input or original.

## Authority boundary

This skill never grants access or approves itself. It never signs, sends, shares, files, pays, destroys or publishes. Material change resets affected review and approval. External effects require exact human authorization, a separate executor, readback and receipt.
