# Maintainer guide

## Release boundary

Distribution-owned code includes contracts, schemas, policies, roles, skills, workflows, runtimes, integrations, synthetic fixtures and verification scripts. Authentication, model credentials, firm configuration, packs, sessions, clients, Matters, documents and Browser state are user-owned. An update that crosses this boundary is a breaking security change.

## Development gate

```sh
npm run verify
npm run documents:canary
npm run hermes:canary
npm run google:canary
npm run operation:canary
git diff --check
```

The full suite must remain clean-room: zero publication findings, symlinks or predecessor hash collisions. Inspect generated PDF pages when the renderer changes. Verify a real installed profile and protected neighboring profiles after distribution changes.

## Architecture changes

Change contracts and schemas before runtime behavior. Preserve exact scope, append-only/hash-chain records, immutable originals, current-version checks, human gates and readback. New roles or skills receive no connector access. New external dependencies require source, license, pin/checksum, SBOM entry and failure-mode tests.

NemoClaw/OpenShell is an optional external security boundary, not a vendored dependency. Do not install it from a mutable branch or a pipe-to-shell command. Review and pin a signed upstream revision, keep provider credentials in the gateway, keep Google OAuth/keyrings in the host executor, and require the fail-closed `security-doctor` attestation described in [NEMOCLAW-HARDENING.md](../security/NEMOCLAW-HARDENING.md).

## Versioning and migration

Never overwrite user-owned files during update. Add a migration manifest, dry-run, backup, exact readback, replay test and rollback. Stale distribution files may be removed only when manifest-owned; displaced user state goes to recovery. A schema change without a tested migration is unreleasable.

## Security response

Follow [INCIDENT-RESPONSE.md](../security/INCIDENT-RESPONSE.md). Preserve evidence, quarantine affected material, revoke only exact grants and publish no confidential payload in issues. Update the threat model, regression tests and SBOM with every remediation.
