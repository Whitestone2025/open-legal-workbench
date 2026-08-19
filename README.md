# Open Legal Workbench

Open Legal Workbench is a clean-room, supervised legal-operations distribution designed to run as an isolated Hermes profile. Its goal is to let a lawyer configure a firm, manage clients and matters, bring their own legal knowledge and templates, and prepare traceable work products without transferring professional judgment to the system.

## Current status

This repository has completed its private bootstrap, but it is not a public release and is not ready for legal production. The effective open-source license, installable Hermes distribution, legal workflows, connectors and release artifacts will be added only after their dedicated verification gates.

The bootstrap currently provides:

- an independent repository boundary;
- a neutral capability specification;
- governance and contribution policies;
- synthetic fixtures containing no real client or matter data;
- a publication scanner, deterministic bootstrap verifier and CI workflow.

## Safety boundary

The workbench may organize evidence, prepare research and draft documents. A qualified professional remains responsible for advice, strategy, approval, signature, delivery and filing. External effects are denied by default and require a separate, exact authorization and executor.

## Verify

Requires Node.js 22 or newer.

```bash
npm test
npm run scan
npm run verify
```

See [AGENTS.md](AGENTS.md) for the repository contract and [DISCLAIMER.md](DISCLAIMER.md) for the current limitations.
