# Legal Control Plane

## Runtime boundary

```text
request
  → ContextResolver (firm/client/matter/run)
  → PolicyEngine (deny / prepare-only / human-only / controlled-external)
  → artifact + immutable ArtifactVersion
  → ApprovalGateway (exact binding, separate decision)
  → ExternalAction (prepared only)
  → ExecutorBoundary or observed human effect
  → readback
  → EffectReceipt + append-only Event
```

## Guarantees

- `ContextResolver` verifies every relationship rather than trusting an envelope.
- `InMemoryControlStore` keeps maps private, freezes returned records and hash-chains events per run.
- `ApprovalGateway` rejects self-approval, expiry, destination drift, content drift and stale versions.
- `ExecutorBoundary` requires an explicitly registered capability and a separate actor.
- The idempotency key derives from the immutable approval binding. Concurrent and later replay returns one receipt.
- Human-only actions have no system execution route. A verified observation can be recorded after the human action without pretending that the agent performed it.

## Development API

```js
const plane = await createLegalControlPlane();
plane.createFirm(...);
plane.createClient(...);
plane.createMatter(...);
plane.createRun(...);
plane.createArtifact(...);
plane.approvals.request(...);
plane.approvals.decide(...);
const action = plane.createExternalAction(...);
await plane.executors.execute(action, ...);
```

This API is not yet a durable database API. OLW-006 will provide storage adapters that implement the same invariants with backups, reconstruction and concurrency controls.
