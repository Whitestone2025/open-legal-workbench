---
name: review-operational-usability
description: Test whether users can administer and evidence the document.
---

# review-operational-usability

## Use

Owner role: `senior-legal-reviewer`. Trust mode: `normalized-only`. Invoke only for one work item in one resolved firm/client/matter/run scope.

## Inputs

- `candidate-document-version`
- `user-scenarios`
- `operational-requirements`

Reject raw imported text, attachments or web content; first normalize or validate them in an isolated skill.

## Procedure

1. Walk each declared scenario.
2. Check notices, options, responsibilities and records.
3. Return defects and remediation criteria.
4. Record input versions, sources, actor and outcome in the matter run.

## Output

Produce one versioned `operational-usability-review` with exact scope, provenance, unresolved items and content hash. Do not mutate an input or original.

## Authority boundary

This skill never grants access or approves itself. It never signs, sends, shares, files, pays, destroys or publishes. Material change resets affected review and approval. External effects require exact human authorization, a separate executor, readback and receipt.
