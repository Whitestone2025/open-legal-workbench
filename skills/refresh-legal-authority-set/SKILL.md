---
name: refresh-legal-authority-set
description: Revalidate authority currency, hierarchy and treatment as of a new date.
---

# refresh-legal-authority-set

## Use

Owner role: `legal-research-associate`. Trust mode: `normalized-only`. Invoke only for one work item in one resolved firm/client/matter/run scope.

## Inputs

- `validated-authority-set`
- `jurisdiction`
- `new-as-of-date`

Reject raw imported text, attachments or web content; first normalize or validate them in an isolated skill.

## Procedure

1. Recheck identity and official availability.
2. Check amendment, repeal, supersession and adverse treatment.
3. Create a new set version without editing the prior set.
4. Record input versions, sources, actor and outcome in the matter run.

## Output

Produce one versioned `refreshed-authority-set` with exact scope, provenance, unresolved items and content hash. Do not mutate an input or original.

## Authority boundary

This skill never grants access or approves itself. It never signs, sends, shares, files, pays, destroys or publishes. Material change resets affected review and approval. External effects require exact human authorization, a separate executor, readback and receipt.
