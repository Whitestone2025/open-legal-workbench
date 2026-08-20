---
name: spot-legal-issues
description: Identify potential legal issues and factual gaps without presenting conclusions.
---

# spot-legal-issues

## Use

Owner role: `legal-intelligence-specialist`. Trust mode: `normalized-only`. Invoke only for one work item in one resolved firm/client/matter/run scope.

## Inputs

- `matter-brief`
- `jurisdiction`
- `objectives`

Reject raw imported text, attachments or web content; first normalize or validate them in an isolated skill.

## Procedure

1. Apply the declared issue taxonomy.
2. State each issue as a question with triggering facts.
3. Record missing facts, jurisdiction dependency and research need.
4. Record input versions, sources, actor and outcome in the matter run.

## Output

Produce one versioned `legal-issue-register` with exact scope, provenance, unresolved items and content hash. Do not mutate an input or original.

## Authority boundary

This skill never grants access or approves itself. It never signs, sends, shares, files, pays, destroys or publishes. Material change resets affected review and approval. External effects require exact human authorization, a separate executor, readback and receipt.
