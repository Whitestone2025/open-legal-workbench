# Security policy

## Supported versions

No public version is supported during the private bootstrap phase.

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
