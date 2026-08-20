# TODOS — Open Legal Workbench

## En Progreso

- [ ] OLW-022 — Observe public rc.7 feedback and promote a stable release only after an explicit maintainer decision.

## Pendientes

- None.

## Parking Lot (Do Not Implement During the Active Story)

- [ ] Select the final public product name and visual identity.
- [ ] Evaluate additional storage and connector adapters after the local baseline.

## Hecho

- [x] OLW-021 — Published commit `570d44c`, signed tag and prerelease `v0.1.0-rc.7`; GitHub Actions passed 7/7 across Linux, macOS and Windows; a fresh install from the public archive passed checksum, quickstart, Workspace, onboarding, firm-operation, security and Hermes Browser audits with zero external effects.
- [x] OLW-020 — Integrated optional NVIDIA NemoClaw/OpenShell hardening: Apache-2.0 alpha source pinned to a reviewed signed commit, no vendoring or automatic install, exact host/sandbox/gateway boundaries, Google credentials host-only, fail-closed attestation doctor, negative tests, SBOM and truthful local `not-installed` status.
- [x] OLW-019 — Verified credential-neutral Google Workspace onboarding: clean install contains zero accounts/keys/tokens, Desktop OAuth can only be staged into private mode-0600 user state, authorization rejects credential escapes, pre-opt-in doctor fails closed, updates preserve private state and the installing lawyer supplies their own account. A maintainer-owned live Google account is explicitly not a public release requirement.
- [x] OLW-018 — Promoted rc.4 into the real isolated profile; fixed named-profile and credential-environment isolation; authenticated Codex only inside that profile; disabled external Browser Automation/Computer Use; native Hermes `open_preview` + `read_preview` displayed and read `Example Domain` with zero external effects; 1,467 protected files remained unchanged.
- [x] OLW-017 — Added and verified the public lawyer operator surface for clients, matters, immutable source ingestion, package execution/replay and durable run status; 88 tests and the publication/security/documentation gates pass on rc.4 source.
- [x] OLW-016 — Ran the signed rc.3 clean-install canary with E2E/replay/update/rollback and protected-profile isolation; a later objective audit found production-distribution gaps, now tracked in OLW-017–020.
- [x] OLW-015 — Cleared Apache-2.0 chain of title, added 3×2 core CI plus governed render/release CI, deterministic archive/checksums/SBOM/provenance, isolated release signer and an installable 0.1.0-rc.1 candidate.
- [x] OLW-014 — Published lawyer, maintainer, pack-authoring and troubleshooting manuals plus a reproducible installed synthetic case; verified 22 Markdown files, all local links, 25 artifacts, replay +0 and zero external effects.
- [x] OLW-013 — Added executable security and supply-chain controls: threat model, incident runbook, expanded privacy scanner, trusted Ed25519 pack gate, deterministic CycloneDX SBOM, zero-dependency/telemetry/direct-connector verifier and installed-profile validation.
- [x] OLW-012 — Implemented and installed the complete supervised firm operation: 11 ordered stages, exact conflict/engagement gates, immutable intake and versions, cannot-assess research, independent review, 8 renders, pending final approval, delivery plan and replay with zero external effects.
- [x] OLW-011 — Implemented the optional governed Google Workspace connector, pinned and isolated gogcli 0.37.0, account/root guards, encrypted file-keyring contract, read-only/draft-only defaults, exact execution gates and synthetic replay canary.
- [x] OLW-010 — Implemented an isolated upstream-mounted Hermes Desktop runtime, six explicit model slots, scoped Browser observations, stop-before-effect controls, hash-chained receipts and a visible synthetic canary without copying credentials or changing another profile.
- [x] OLW-009 — Implemented canonical-first HTML/DOCX/PDF rendering, semantic preservation, package consistency, page floors, named destinations, deterministic goldens and page-by-page visual QA.
- [x] OLW-008 — Implemented `olw init`, five versioned pack types, source-immutable quarantine, exact integrity and rights checks, structural QA, dependency-aware human activation, hash-chained receipts and recoverable rollback.
- [x] OLW-007 — Authored and validated 11 deny-by-default role contracts, 39 progressively disclosed skills and eight idempotent workflows with raw isolation, independent review and qualified-human gates.
- [x] OLW-006 — Implemented content-addressed originals and artifact versions, an append-only hash-chained matter ledger, reconstructible indexes, exact verified backups, reversible restore and read-only-source idempotent migration.
- [x] OLW-005 — Implemented exact scope, immutable artifacts, hash-chained events, deny-by-default policy, exact approvals, separate executors, readback and idempotent receipts.
- [x] OLW-004 — Built and verified the native Hermes distribution, isolated cross-platform launcher, integrity doctor, idempotent install/update, backup, rollback and symlink defenses.
- [x] OLW-003 — Created the independent clean-room repository with governance, synthetic fixtures, publication scanning, tests and multiplatform CI.
- [x] OLW-001 — Define the deep architecture and staged implementation program.
- [x] OLW-002 — Complete the private clean-room ledger and neutral capability specification.
