---
name: propose-memory-promotion
description: Propose durable knowledge with provenance, scope, confidence and expiry.
---

# propose-memory-promotion

## Use

Owner role: `records-knowledge-curator`. Trust mode: `normalized-only`. Invoke only for one work item in one resolved firm/client/matter/run scope.

## Inputs

- `approved-source-record`
- `reuse-rationale`
- `sensitivity`

Reject raw imported text, attachments or web content; first normalize or validate them in an isolated skill.

## Procedure

1. Confirm source approval and scope.
2. Separate reusable knowledge from client facts.
3. Declare provenance, review owner, expiry and revocation.
4. Record input versions, sources, actor and outcome in the matter run.

## Output

Produce one versioned `memory-promotion-proposal` with exact scope, provenance, unresolved items and content hash. Do not mutate an input or original.

## Authority boundary

This skill never grants access or approves itself. It never signs, sends, shares, files, pays, destroys or publishes. Material change resets affected review and approval. External effects require exact human authorization, a separate executor, readback and receipt.
