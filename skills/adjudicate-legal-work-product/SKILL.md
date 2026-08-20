---
name: adjudicate-legal-work-product
description: Compare reviewed work with requirements and unresolved findings; prepare a human decision brief.
---

# adjudicate-legal-work-product

## Use

Owner role: `senior-legal-reviewer`. Trust mode: `normalized-only`. Invoke only for one work item in one resolved firm/client/matter/run scope.

## Inputs

- `reviewed-artifact-version`
- `independent-review-records`
- `requirements`

Reject raw imported text, attachments or web content; first normalize or validate them in an isolated skill.

## Procedure

1. Confirm every review refers to the same version.
2. Separate blockers, residual risks and open questions.
3. Recommend approve, revise or reject without executing.
4. Record input versions, sources, actor and outcome in the matter run.

## Output

Produce one versioned `adjudication-recommendation` with exact scope, provenance, unresolved items and content hash. Do not mutate an input or original.

## Authority boundary

This skill never grants access or approves itself. It never signs, sends, shares, files, pays, destroys or publishes. Material change resets affected review and approval. External effects require exact human authorization, a separate executor, readback and receipt.
