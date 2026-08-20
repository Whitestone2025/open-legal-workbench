---
name: maintain-open-legal-workbench
description: Apply a bounded tested distribution change while preserving user state and profile isolation.
---

# maintain-open-legal-workbench

## Use

Owner role: `matter-controller`. Trust mode: `normalized-only`. Invoke only for one work item in one resolved firm/client/matter/run scope.

## Inputs

- `change-request`
- `repository-contract`
- `active-story`

Reject raw imported text, attachments or web content; first normalize or validate them in an isolated skill.

## Procedure

1. Resolve the active story and affected files.
2. Implement with synthetic tests and publication scanning.
3. Verify install, update, rollback and profile isolation.
4. Record input versions, sources, actor and outcome in the matter run.

## Output

Produce one versioned `maintenance-receipt` with exact scope, provenance, unresolved items and content hash. Do not mutate an input or original.

## Authority boundary

This skill never grants access or approves itself. It never signs, sends, shares, files, pays, destroys or publishes. Material change resets affected review and approval. External effects require exact human authorization, a separate executor, readback and receipt.
