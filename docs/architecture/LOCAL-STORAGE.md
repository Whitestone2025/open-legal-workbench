# Local storage backend

The default backend is a user-owned, local filesystem workspace. It is suitable for development and single-machine operation; it is not a substitute for encrypted disks, operating-system access control or an external backup policy.

## Matter layout

Every operation resolves one exact `firmId/clientId/matterId/runId` scope. User-supplied filenames are metadata only and never determine paths.

```text
<workspace>/
  firms/<firm>/clients/<client>/matters/<matter>/runs/<run>/
    ledger.ndjson
    index.json
    blobs/sha256/<first-two-hash-characters>/<sha256>
  .olw/
    locks/
    backups/<scope-hash>/<backup-id>/
    staging/
    recovery/<scope-hash>/<recovery-id>/
```

`ledger.ndjson` and the referenced blobs are canonical. `index.json` is a cache reconstructed deterministically from the ledger. Backups and displaced restore states are recoverable records; lock and staging paths are transient.

## Write and verification rules

- Each matter has a single-writer lock. Concurrent requests serialize before reading or appending the ledger.
- Blobs are addressed by SHA-256, read back after writing and made read-only where the platform supports POSIX modes.
- Ledger entries contain sequential numbers, payload hashes, previous hashes and entry hashes. Partial, reordered or modified entries fail closed.
- Original identity includes bytes and provenance. Identical bytes may share a blob without collapsing distinct provenance records.
- An artifact/version pair cannot be rebound to different bytes or a different control-plane content hash.
- Full verification reconstructs the index, checks every referenced blob and rejects unreferenced files.

## Backup and restore

`backupMatter` verifies the active matter, copies a snapshot, hashes the exact file set, promotes it atomically and verifies it again before recording success. `restoreMatter` verifies the backup twice, stages it, moves the current matter into `.olw/recovery`, promotes the verified snapshot and records the restore. It never deletes the displaced state.

Restoration is a recovery action, not a selective merge. A professional operator must inspect the recovery directory before deciding whether later material should be re-ingested.

## Migration

A migration manifest declares every relative source path, expected hash, media type, display name and observation time. `planMigration` validates the complete source without creating the destination workspace. `executeMigration` rechecks bytes immediately before ingestion, reads each stored blob back, never writes to the source and records one idempotent completion entry.

Source and destination roots may not overlap. Absolute paths, parent traversal, symlinks, duplicate paths and hash mismatches are rejected before destination writes.

## Adapter requirement

Future cloud or database adapters must preserve every invariant in `contracts/storage/backend.json`: exact scope, immutable originals and versions, append-only history, reconstructible indexes, verified readback, idempotent migration and recoverable restore. Remote object names are never legal identity.
