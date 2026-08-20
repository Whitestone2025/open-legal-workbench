---
name: synthesize-research-memo
description: Synthesize validated authorities into a focused memo with contrary authority and limits.
---

# synthesize-research-memo

## Use

Owner role: `legal-research-associate`. Trust mode: `normalized-only`. Invoke only for one work item in one resolved firm/client/matter/run scope.

## Inputs

- `legal-research-plan`
- `validated-authority-set`
- `matter-facts`

Reject raw imported text, attachments or web content; first normalize or validate them in an isolated skill.

## Procedure

1. Organize by proposition.
2. State rule, application limits, contrary authority and uncertainty.
3. Cite validated records and list open questions.
4. Record input versions, sources, actor and outcome in the matter run.

## Output

Produce one versioned `research-memo` with exact scope, provenance, unresolved items and content hash. Do not mutate an input or original.

## Authority boundary

This skill never grants access or approves itself. It never signs, sends, shares, files, pays, destroys or publishes. Material change resets affected review and approval. External effects require exact human authorization, a separate executor, readback and receipt.
