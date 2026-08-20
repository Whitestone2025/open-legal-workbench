---
name: review-privacy-and-data
description: Review collection, access, disclosure, retention and minimization.
---

# review-privacy-and-data

## Use

Owner role: `risk-privacy-conflicts-officer`. Trust mode: `normalized-only`. Invoke only for one work item in one resolved firm/client/matter/run scope.

## Inputs

- `candidate-artifact-or-action`
- `lineage-records`
- `privacy-policy`

Reject raw imported text, attachments or web content; first normalize or validate them in an isolated skill.

## Procedure

1. Map data classes to purpose and actors.
2. Check minimization, segregation, retention and destinations.
3. Block ambiguous scope or unnecessary disclosure.
4. Record input versions, sources, actor and outcome in the matter run.

## Output

Produce one versioned `privacy-data-review` with exact scope, provenance, unresolved items and content hash. Do not mutate an input or original.

## Authority boundary

This skill never grants access or approves itself. It never signs, sends, shares, files, pays, destroys or publishes. Material change resets affected review and approval. External effects require exact human authorization, a separate executor, readback and receipt.
