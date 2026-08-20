---
name: review-legal-substance
description: Independently review propositions, risk allocation and authority fit.
---

# review-legal-substance

## Use

Owner role: `senior-legal-reviewer`. Trust mode: `normalized-only`. Invoke only for one work item in one resolved firm/client/matter/run scope.

## Inputs

- `candidate-document-version`
- `validated-authority-set`
- `issue-map`

Reject raw imported text, attachments or web content; first normalize or validate them in an isolated skill.

## Procedure

1. Confirm independence and exact version.
2. Verify propositions against authority and facts.
3. Report unsupported conclusions, risk choices and decisions.
4. Record input versions, sources, actor and outcome in the matter run.

## Output

Produce one versioned `legal-substance-review` with exact scope, provenance, unresolved items and content hash. Do not mutate an input or original.

## Authority boundary

This skill never grants access or approves itself. It never signs, sends, shares, files, pays, destroys or publishes. Material change resets affected review and approval. External effects require exact human authorization, a separate executor, readback and receipt.
