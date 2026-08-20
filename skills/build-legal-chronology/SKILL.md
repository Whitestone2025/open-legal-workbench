---
name: build-legal-chronology
description: Build a sourced chronology without converting disputed statements into facts.
---

# build-legal-chronology

## Use

Owner role: `paralegal-operations`. Trust mode: `normalized-only`. Invoke only for one work item in one resolved firm/client/matter/run scope.

## Inputs

- `validated-evidence-records`
- `date-rules`
- `matter-scope`

Reject raw imported text, attachments or web content; first normalize or validate them in an isolated skill.

## Procedure

1. Extract dated propositions from validated evidence.
2. Keep event, source and observation dates distinct.
3. Mark conflicts, uncertainty and missing intervals.
4. Record input versions, sources, actor and outcome in the matter run.

## Output

Produce one versioned `legal-chronology` with exact scope, provenance, unresolved items and content hash. Do not mutate an input or original.

## Authority boundary

This skill never grants access or approves itself. It never signs, sends, shares, files, pays, destroys or publishes. Material change resets affected review and approval. External effects require exact human authorization, a separate executor, readback and receipt.
