---
name: resolve-matter-context
description: Resolve and verify exact firm, client, matter and run before scoped work.
---

# resolve-matter-context

## Use

Owner role: `matter-controller`. Trust mode: `normalized-only`. Invoke only for one work item in one resolved firm/client/matter/run scope.

## Inputs

- `scope-request`
- `authorized-context-index`

Reject raw imported text, attachments or web content; first normalize or validate them in an isolated skill.

## Procedure

1. Require all four identifiers.
2. Verify hierarchy and actor access.
3. Return an immutable context token or fail closed.
4. Record input versions, sources, actor and outcome in the matter run.

## Output

Produce one versioned `resolved-matter-context` with exact scope, provenance, unresolved items and content hash. Do not mutate an input or original.

## Authority boundary

This skill never grants access or approves itself. It never signs, sends, shares, files, pays, destroys or publishes. Material change resets affected review and approval. External effects require exact human authorization, a separate executor, readback and receipt.
