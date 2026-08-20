# Architecture index

Open Legal Workbench separates immutable distribution code from user-owned state and separates legal preparation from external execution.

```text
Hermes Desktop
  └─ isolated profile home
      ├─ distribution-owned contracts, roles, skills and workflows
      ├─ firm-owned configuration, packs and templates
      └─ user-owned sessions, clients, matters, documents and credentials

Legal request
  → context resolution
  → policy evaluation
  → preparation and review
  → exact human approval
  → separate executor
  → readback and effect receipt
```

The capability contract is in `docs/spec/CAPABILITY-SPEC.json`. Detailed runtime, data, connector and document-factory decisions are implemented in later stories, never inferred from this overview.

The dedicated app, model-slot and internal Browser contract is documented in [HERMES-DESKTOP-RUNTIME.md](HERMES-DESKTOP-RUNTIME.md).

The optional, account-bound Google adapter is documented in [GOOGLE-WORKSPACE.md](GOOGLE-WORKSPACE.md).

The supervised client-to-delivery-plan lifecycle is documented in [FIRM-OPERATION.md](FIRM-OPERATION.md).
