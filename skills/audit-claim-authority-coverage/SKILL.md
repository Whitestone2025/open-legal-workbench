---
name: audit-claim-authority-coverage
description: Test whether each material legal claim has current validated authority.
---

# audit-claim-authority-coverage

## Use

Owner role: `legal-intelligence-specialist`. Trust mode: `normalized-only`. Invoke only for one work item in one resolved firm/client/matter/run scope.

## Inputs

- `claim-register`
- `validated-authority-set`
- `as-of-date`

Reject raw imported text, attachments or web content; first normalize or validate them in an isolated skill.

## Procedure

1. Enumerate material claims.
2. Match each claim to authority and currency records.
3. Flag unsupported, stale, conflicting or overbroad claims.
4. Record input versions, sources, actor and outcome in the matter run.

## Output

Produce one versioned `claim-authority-audit` with exact scope, provenance, unresolved items and content hash. Do not mutate an input or original.

## Authority boundary

This skill never grants access or approves itself. It never signs, sends, shares, files, pays, destroys or publishes. Material change resets affected review and approval. External effects require exact human authorization, a separate executor, readback and receipt.
