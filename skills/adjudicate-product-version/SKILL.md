---
name: adjudicate-product-version
description: Determine whether a product-pack version satisfies coverage and release gates.
---

# adjudicate-product-version

## Use

Owner role: `senior-legal-reviewer`. Trust mode: `normalized-only`. Invoke only for one work item in one resolved firm/client/matter/run scope.

## Inputs

- `candidate-product-version`
- `coverage-results`
- `independent-reviews`

Reject raw imported text, attachments or web content; first normalize or validate them in an isolated skill.

## Procedure

1. Verify the exact candidate and dependencies.
2. Compare evidence with release criteria.
3. Prepare a promotion recommendation for human decision.
4. Record input versions, sources, actor and outcome in the matter run.

## Output

Produce one versioned `product-version-recommendation` with exact scope, provenance, unresolved items and content hash. Do not mutate an input or original.

## Authority boundary

This skill never grants access or approves itself. It never signs, sends, shares, files, pays, destroys or publishes. Material change resets affected review and approval. External effects require exact human authorization, a separate executor, readback and receipt.
