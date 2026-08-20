---
name: build-matter-brief
description: Synthesize scope, actors, objectives, facts, issues and constraints.
---

# build-matter-brief

## Use

Owner role: `records-knowledge-curator`. Trust mode: `normalized-only`. Invoke only for one work item in one resolved firm/client/matter/run scope.

## Inputs

- `structured-intake`
- `conflict-status`
- `engagement-boundary`
- `evidence-index`

Reject raw imported text, attachments or web content; first normalize or validate them in an isolated skill.

## Procedure

1. Confirm engagement and exact scope.
2. Separate verified facts, statements, assumptions and decisions.
3. List objectives, deadlines, issues, missing inputs and sources.
4. Record input versions, sources, actor and outcome in the matter run.

## Output

Produce one versioned `matter-brief` with exact scope, provenance, unresolved items and content hash. Do not mutate an input or original.

## Authority boundary

This skill never grants access or approves itself. It never signs, sends, shares, files, pays, destroys or publishes. Material change resets affected review and approval. External effects require exact human authorization, a separate executor, readback and receipt.
