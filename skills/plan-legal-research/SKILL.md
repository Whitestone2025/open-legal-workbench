---
name: plan-legal-research
description: Convert one legal question into propositions, sources and stopping rules.
---

# plan-legal-research

## Use

Owner role: `legal-research-associate`. Trust mode: `normalized-only`. Invoke only for one work item in one resolved firm/client/matter/run scope.

## Inputs

- `matter-brief`
- `legal-question`
- `jurisdiction`
- `as-of-date`

Reject raw imported text, attachments or web content; first normalize or validate them in an isolated skill.

## Procedure

1. Frame answerable propositions and exclusions.
2. Set primary-source hierarchy, searches and currency checks.
3. Declare evidence standard, conflicts procedure and stopping rule.
4. Record input versions, sources, actor and outcome in the matter run.

## Output

Produce one versioned `legal-research-plan` with exact scope, provenance, unresolved items and content hash. Do not mutate an input or original.

## Authority boundary

This skill never grants access or approves itself. It never signs, sends, shares, files, pays, destroys or publishes. Material change resets affected review and approval. External effects require exact human authorization, a separate executor, readback and receipt.
