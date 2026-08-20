# ADR-0003 — Exact-scope Legal Control Plane

- Status: accepted
- Date: 2026-08-19

## Decision

All private legal work resolves an exact `firmId → clientId → matterId → runId` scope before reading or writing a scoped record. The runtime uses immutable artifact versions, append-only hash-chained events, exact approval bindings and a separate executor boundary.

An approval binds scope, artifact, version, action kind, destination, content hash and expiry. A decision records approval or rejection but never invokes an executor. A material content change creates a new artifact version and makes every approval for the prior version stale.

System execution is deny-by-default. Only action kinds classified as controlled external effects can reach a registered idempotent executor. Human-only actions cannot be automated; after the human acts, a separate observer may record verified readback and a hashed receipt. Roles and actor names never create executor authority.

The story uses an in-memory store solely to prove contracts and transitions. Durable storage, locking, recovery and reconstruction belong to the next storage story.

## Consequences

- Cross-client or cross-matter reuse fails even when an object identifier is known.
- Replaying an action returns the existing receipt and never calls the executor again.
- An executor receives the exact idempotency key and must support it at the external boundary.
- External references and readback bodies are hashed in control receipts; sensitive payloads remain in user-owned state.
- Persistence adapters must preserve immutability, event ordering and uniqueness rather than redefining them.
