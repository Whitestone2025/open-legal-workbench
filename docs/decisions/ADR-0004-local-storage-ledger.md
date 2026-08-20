# ADR-0004 — Local content-addressed storage and reconstructible ledger

- Status: accepted
- Date: 2026-08-19

## Decision

The default backend stores matter data locally inside the user-owned workspace. File bytes are addressed by SHA-256 and written once. A matter ledger is append-only and hash-chained; it is the canonical record of originals, artifact versions, backups, restores and completed migrations. `index.json` is derived and may be deleted and rebuilt from the ledger.

Writes acquire an atomic matter lock. Paths are generated only from validated IDs and content hashes. Source names remain metadata and never become filesystem paths. Symlinks, traversal and broad workspace roots are rejected.

Backups copy a verified matter snapshot and record every file hash. Restore verifies the backup, stages it, moves the displaced matter into a recovery directory and promotes the staged snapshot. It does not delete the displaced state.

Migration starts from a manifest with source-relative paths and expected hashes. Dry-run performs all validation without writing. Execution never modifies the source, stores originals through the normal idempotent path and completes only after readback.

## Consequences

- A corrupt index is repairable; a corrupt ledger or blob fails closed and requires a verified backup.
- Duplicate bytes share one blob while retaining distinct evidence metadata when provenance differs.
- Partial migrations are safely resumable because original ingestion and the final migration receipt are idempotent.
- Cloud backends must implement this interface and its invariants rather than treating remote object names as canonical identity.
