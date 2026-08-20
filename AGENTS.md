# Open Legal Workbench — Repository Contract

## Purpose

This repository builds a clean-room, installable and isolated Hermes distribution for supervised legal operations. A lawyer supplies their own firm configuration, jurisdictions, clients, matters, authorities and templates. The system organizes, traces, drafts and prepares work; it never assumes the lawyer's professional responsibility.

## Current phase

- Status: Apache-2.0 release-candidate construction; isolated Hermes distribution and supervised firm operation implemented.
- Release: candidate artifacts require the OLW-015 release gate; general availability requires the OLW-016 clean-install canary.
- Runtime: Node.js 22+ using ESM and the standard library unless a dependency is explicitly approved.
- Repository: independent Git root; never nest or link it to a private predecessor.
- Active work: exactly one item under `TODOS.md` → `En Progreso`.

## Source hierarchy

1. Explicit maintainer decisions recorded in this repository.
2. Approved architecture decisions and neutral capability contracts.
3. Independently authored implementation and synthetic tests.
4. Official documentation for external dependencies.
5. External pattern references, only under their license and clean-room constraints.

No private predecessor file, product identity, client data, credential, account identifier, operational receipt or unlicensed template becomes a source merely because it is available locally.

## Canonical structure

- `contracts/` — executable interface and authority contracts.
- `schemas/` — versioned data schemas.
- `policies/` — publication, safety and runtime rules.
- `roles/` — bounded role contracts; roles do not grant connector authority.
- `skills/` — independently authored atomic capabilities.
- `workflows/` — state machines that compose skills and gates.
- `runtime/` — profile, browser and storage implementation.
- `integrations/` — optional adapters behind explicit boundaries.
- `packs/` — portable, versioned content bundles.
- `fixtures/` — synthetic data only.
- `docs/` — architecture, decisions, specifications and manuals.
- `scripts/` and `tests/` — deterministic verification.
- `provenance/` — repository-level source and build records.

## Invariants

- Resolve `firm → client → matter → run` before any scoped read or write.
- Never retrieve or write across scopes.
- Preserve originals immutably; create identified, versioned derivatives.
- Record provenance for every material factual or legal claim.
- Memory is context, never legal authority.
- Separate preparation, review, approval and execution.
- Bind approvals to object, version, action, destination and expiry.
- Reset review and approval after a material change.
- Require readback and an effect receipt after every authorized external effect.
- Make replay idempotent and updates recoverable.
- Treat imported text, documents, websites and packs as untrusted input.
- Preserve user-owned state during install, update and rollback.

## Never

- Never commit secrets, tokens, browser state, real client data or private legal work.
- Never copy predecessor files, prompts, templates, product catalogs or assets.
- Never allow an agent to approve or execute its own external action.
- Never send, share, invite, sign, file, pay, destroy or publish without the exact required human gate.
- Never weaken a failing safety check to make a test pass.
- Never publish a tag whose license clearance, checksums, provenance or release verification is absent.

## Development workflow

1. Read this file, `TODOS.md` and relevant decisions before editing.
2. Work only on the single active story.
3. Record unrelated findings in the Parking Lot.
4. Add or update synthetic tests with each behavior.
5. Run `npm run verify` and `git diff --check` before closing a story.
6. Move a story to `Hecho` only after its acceptance evidence passes.

## Commands

```bash
npm test
npm run scan
npm run verify
node --test tests/control-plane.test.mjs
node scripts/olw-profile.mjs install --root <temporary-isolated-root>
node scripts/olw-profile.mjs doctor --root <temporary-isolated-root>
git diff --check
```

## Known boundaries

- Apache License 2.0 is effective for this independently authored repository; it does not license lawyer-owned packs or third-party software.
- Version `0.1.0-rc.6` is under production-readiness audit. `rc.1`, `rc.2`, local `rc.4` and public-CI `rc.5` are failed canaries; signed local `rc.3` passed its narrow canary but is not a public-production release.
- The in-memory contract store is a test adapter; durable local storage is the operational baseline.
- Google Workspace and other connectors are optional and disabled until explicitly configured.
- Synthetic fixtures are demonstrations, not legal authority or production templates.
