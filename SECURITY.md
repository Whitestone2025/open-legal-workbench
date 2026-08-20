# Security policy

## Supported versions

The latest `0.1.x` release candidate receives security fixes. Release
candidates are evaluation software and do not imply suitability for live legal
work.

## Reporting a vulnerability

Do not open a public issue containing credentials, personal data, client facts, confidential documents or exploit details. Send a minimal private report to the security contact designated by the repository owner. Include the affected version, reproducible conditions, impact and whether any real data was exposed.

## Security invariants

- Secrets and browser state never enter Git.
- Client and matter scope is explicit and fail-closed.
- Originals are immutable and derivatives are versioned.
- External effects are denied by default.
- An approval never executes its own action.
- Sensitive logs contain identifiers and hashes, not confidential payloads.
- Install, update and rollback preserve user-owned state.
- Public, community and registry packs require a trusted Ed25519 signature over the exact manifest digest.
- Roles, skills and workflows cannot call connectors directly.
- The committed CycloneDX SBOM must match the deterministic generator.
- Optional NemoClaw/OpenShell mode must fail closed unless the exact reviewed source and every required sandbox control are attested; it never receives Google OAuth or keyring material.

See [the threat model](docs/security/THREAT-MODEL.md), [NemoClaw hardening contract](docs/security/NEMOCLAW-HARDENING.md) and [incident response runbook](docs/security/INCIDENT-RESPONSE.md).
