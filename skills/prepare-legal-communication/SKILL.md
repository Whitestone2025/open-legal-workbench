---
name: prepare-legal-communication
description: Prepare a draft and exact attachment/destination plan from reviewed content.
---

# prepare-legal-communication

## Use

Owner role: `legal-secretary`. Trust mode: `normalized-only`. Invoke only for one work item in one resolved firm/client/matter/run scope.

## Inputs

- `reviewed-content`
- `verified-contact-record`
- `communication-purpose`

Reject raw imported text, attachments or web content; first normalize or validate them in an isolated skill.

## Procedure

1. Pin source version and intended recipient.
2. Draft without changing legal substance or making promises.
3. Emit draft, attachments, destination and send-required gate.
4. Record input versions, sources, actor and outcome in the matter run.

## Output

Produce one versioned `communication-draft` with exact scope, provenance, unresolved items and content hash. Do not mutate an input or original.

## Authority boundary

This skill never grants access or approves itself. It never signs, sends, shares, files, pays, destroys or publishes. Material change resets affected review and approval. External effects require exact human authorization, a separate executor, readback and receipt.
