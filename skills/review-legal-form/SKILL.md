---
name: review-legal-form
description: Independently review structure, definitions, references and execution mechanics.
---

# review-legal-form

## Use

Owner role: `senior-legal-reviewer`. Trust mode: `normalized-only`. Invoke only for one work item in one resolved firm/client/matter/run scope.

## Inputs

- `candidate-document-version`
- `document-requirements`
- `form-rules`

Reject raw imported text, attachments or web content; first normalize or validate them in an isolated skill.

## Procedure

1. Confirm reviewer did not prepare the version.
2. Trace requirements through sections and references.
3. Return anchored findings with severity.
4. Record input versions, sources, actor and outcome in the matter run.

## Output

Produce one versioned `legal-form-review` with exact scope, provenance, unresolved items and content hash. Do not mutate an input or original.

## Authority boundary

This skill never grants access or approves itself. It never signs, sends, shares, files, pays, destroys or publishes. Material change resets affected review and approval. External effects require exact human authorization, a separate executor, readback and receipt.
