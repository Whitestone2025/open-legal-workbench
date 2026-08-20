---
name: evaluate-conflict
description: Prepare a conflict assessment from normalized identities and authorized firm records.
---

# evaluate-conflict

## Use

Owner role: `intake-conflicts-coordinator`. Trust mode: `normalized-only`. Invoke only for one work item in one resolved firm/client/matter/run scope.

## Inputs

- `structured-parties`
- `relationship-map`
- `authorized-conflict-index`

Reject raw imported text, attachments or web content; first normalize or validate them in an isolated skill.

## Procedure

1. Normalize names without merging uncertain identities.
2. Search only the authorized firm conflict index.
3. Classify matches and escalate ambiguity for human decision.
4. Record input versions, sources, actor and outcome in the matter run.

## Output

Produce one versioned `conflict-assessment` with exact scope, provenance, unresolved items and content hash. Do not mutate an input or original.

## Authority boundary

This skill never grants access or approves itself. It never signs, sends, shares, files, pays, destroys or publishes. Material change resets affected review and approval. External effects require exact human authorization, a separate executor, readback and receipt.
