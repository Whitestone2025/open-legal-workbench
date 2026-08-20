# Incident response runbook

1. Stop the affected run and all connector executors. Do not delete evidence or rewrite ledgers.
2. Record firm/client/matter/run, observed time, actor, affected versions and current hashes without copying confidential payloads into an issue.
3. Revoke the exact connector grant or token only when compromise is suspected; preserve the encrypted configuration and receipts for investigation.
4. Quarantine the pack, artifact or imported source. Never promote another version merely because it is newer.
5. Snapshot and verify the affected Matter, profile manifest and receipt chains. Compare against a known release manifest and SBOM.
6. Determine exposure: which exact principals, roots, recipients, files and time window were involved. “No evidence found” is not proof of no exposure.
7. Notify the repository security contact privately. Client, regulatory and professional notifications remain decisions for qualified counsel.
8. Remediate by a reviewed update, rotate affected credentials, replay only idempotent internal work and verify readback.
9. Close only after containment, root cause, recovery verification and a durable lesson. Destruction follows the firm's retention policy and a separate human gate.
