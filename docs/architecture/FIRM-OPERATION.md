# Complete supervised firm operation

The operation engine joins the control, storage, research, document and delivery boundaries into one resumable matter-scoped run. It does not turn an agent into a lawyer and it never treats workflow completion as legal approval.

The lawyer-facing entrypoints are `olw create-client`, `olw open-matter`,
`olw ingest-source`, `olw run-package` and `olw run-status`. The CLI validates
the installed profile, binds the run to registered conflict and engagement
decisions, resolves referenced files relative to the operation specification,
rejects symlinks and reports the exact render directory.

## Ordered lifecycle

```text
firm → client → conflict → engagement → matter
     → ingest → research → draft → review → render → delivery plan
```

Conflict clearance and engagement acceptance must be exact decisions by a qualified human before a Matter opens. The original is stored immutably; extracted facts are a derived artifact. Research must contain supported propositions or explicitly return `cannot_assess`. Drafting and review use different actors. Rendering creates HTML, DOCX, PDF and a manifest for each document. Delivery remains a plan with `authorizedToSend=false` and `authorizedToShare=false`.

Every transition creates an immutable transition version, note, event and hash-chained idempotent receipt. Intake, research, canonical documents, review, renders and delivery plan add their own immutable artifact versions. Conflict and engagement contain exact human decisions; the rendered package creates a third, pending qualified-human approval. The completed terminal state is `awaiting-professional-approval`, never `delivered` or `final legal advice`.

## Replay and recovery

The exact scope and complete input bind the run. Repeating identical input returns the existing state and adds no artifacts, receipts or effects. Different input under the same run fails with `OPERATION_INPUT_CONFLICT`; a new material instruction requires a new run or an explicit versioned continuation.

## Synthetic canary

```sh
npm run operation:canary
```

The canary uses only `example.invalid`, a fictional jurisdiction and synthetic documents. It produces two documents in four tracked formats, ends at professional approval and performs zero send, share, signature, filing, payment or deletion effects.
