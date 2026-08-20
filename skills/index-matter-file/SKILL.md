---
name: index-matter-file
description: Refresh a scope-bound index of originals, derivatives, reviews and approvals.
---

# index-matter-file

## Use

Owner role: `records-knowledge-curator`. Trust mode: `normalized-only`. Invoke only for one work item in one resolved firm/client/matter/run scope.

## Inputs

- `matter-ledger`
- `artifact-lineage-records`
- `control-records`

Reject raw imported text, attachments or web content; first normalize or validate them in an isolated skill.

## Procedure

1. Reconstruct entries from canonical records.
2. Group by function without moving originals.
3. Expose current, superseded and missing-lineage records.
4. Record input versions, sources, actor and outcome in the matter run.

## Output

Produce one versioned `matter-file-index` with exact scope, provenance, unresolved items and content hash. Do not mutate an input or original.

## Authority boundary

This skill never grants access or approves itself. It never signs, sends, shares, files, pays, destroys or publishes. Material change resets affected review and approval. External effects require exact human authorization, a separate executor, readback and receipt.
