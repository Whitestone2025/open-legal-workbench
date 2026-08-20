---
name: audit-legal-skill-quality
description: Evaluate a skill contract, tests and outputs against safety and evidence requirements.
---

# audit-legal-skill-quality

## Use

Owner role: `risk-privacy-conflicts-officer`. Trust mode: `normalized-only`. Invoke only for one work item in one resolved firm/client/matter/run scope.

## Inputs

- `skill-contract`
- `synthetic-test-evidence`
- `policy-set`

Reject raw imported text, attachments or web content; first normalize or validate them in an isolated skill.

## Procedure

1. Check atomicity, inputs, outputs and authority boundary.
2. Test failure paths, isolation and untrusted-input handling.
3. Report defects without editing or approving the skill.
4. Record input versions, sources, actor and outcome in the matter run.

## Output

Produce one versioned `skill-quality-audit` with exact scope, provenance, unresolved items and content hash. Do not mutate an input or original.

## Authority boundary

This skill never grants access or approves itself. It never signs, sends, shares, files, pays, destroys or publishes. Material change resets affected review and approval. External effects require exact human authorization, a separate executor, readback and receipt.
