---
name: red-team-legal-package
description: Independently challenge a package for adverse readings, omissions and privacy exposure.
---

# red-team-legal-package

## Use

Owner role: `risk-privacy-conflicts-officer`. Trust mode: `normalized-only`. Invoke only for one work item in one resolved firm/client/matter/run scope.

## Inputs

- `candidate-package`
- `requirements`
- `threat-scenarios`

Reject raw imported text, attachments or web content; first normalize or validate them in an isolated skill.

## Procedure

1. Assume prior conclusions may be wrong.
2. Test contradictory readings, missing cases and misuse paths.
3. Rank findings and state remediation evidence.
4. Record input versions, sources, actor and outcome in the matter run.

## Output

Produce one versioned `red-team-report` with exact scope, provenance, unresolved items and content hash. Do not mutate an input or original.

## Authority boundary

This skill never grants access or approves itself. It never signs, sends, shares, files, pays, destroys or publishes. Material change resets affected review and approval. External effects require exact human authorization, a separate executor, readback and receipt.
