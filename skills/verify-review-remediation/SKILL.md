---
name: verify-review-remediation
description: Verify a new version resolves findings without introducing unreviewed material change.
---

# verify-review-remediation

## Use

Owner role: `senior-legal-reviewer`. Trust mode: `normalized-only`. Invoke only for one work item in one resolved firm/client/matter/run scope.

## Inputs

- `prior-version`
- `new-version`
- `review-findings`
- `remediation-record`

Reject raw imported text, attachments or web content; first normalize or validate them in an isolated skill.

## Procedure

1. Confirm independence and lineage.
2. Check each finding against changed locations.
3. Classify resolved, unresolved and new changes.
4. Record input versions, sources, actor and outcome in the matter run.

## Output

Produce one versioned `remediation-verification` with exact scope, provenance, unresolved items and content hash. Do not mutate an input or original.

## Authority boundary

This skill never grants access or approves itself. It never signs, sends, shares, files, pays, destroys or publishes. Material change resets affected review and approval. External effects require exact human authorization, a separate executor, readback and receipt.
