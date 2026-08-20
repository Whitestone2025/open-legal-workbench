---
name: assemble-filing-package
description: Assemble a filing-ready package for human submission.
---

# assemble-filing-package

## Use

Owner role: `paralegal-operations`. Trust mode: `normalized-only`. Invoke only for one work item in one resolved firm/client/matter/run scope.

## Inputs

- `reviewed-artifact-versions`
- `filing-requirements`
- `exhibit-index`

Reject raw imported text, attachments or web content; first normalize or validate them in an isolated skill.

## Procedure

1. Resolve forum, deadline and exact versions.
2. Order documents and exhibits without changing content.
3. Emit manifest, exceptions and human-submit checklist.
4. Record input versions, sources, actor and outcome in the matter run.

## Output

Produce one versioned `prepared-filing-package` with exact scope, provenance, unresolved items and content hash. Do not mutate an input or original.

## Authority boundary

This skill never grants access or approves itself. It never signs, sends, shares, files, pays, destroys or publishes. Material change resets affected review and approval. External effects require exact human authorization, a separate executor, readback and receipt.
