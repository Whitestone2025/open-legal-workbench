# ADR-0001 — Independent clean-room implementation

- Status: accepted
- Date: 2026-08-19

## Context

The product must reproduce a verified set of observable legal-operations capabilities while remaining distributable to unrelated firms. Available predecessor systems contain private identity, client context, operational records, credentials, product-specific configuration and material without a public license.

## Decision

Build a new Git repository from independently authored files using a neutral capability specification. Do not copy predecessor source, prompts, templates, assets or documentation. Keep the predecessor inventory and hash ledger in a private control repository; the public candidate contains only neutral contracts and its own publication scanner.

The repository remains private and unlicensed until a later chain-of-title and release review. Every example is synthetic. External runtimes and connectors remain external, version-pinned dependencies rather than vendored source.

## Consequences

- Functional parity is proven by behavioral contracts and tests, not matching implementation text.
- Private history and evidence do not enter the distributable repository.
- Each future feature must pass provenance and publication checks.
- Publication cannot occur before the explicit license and release gate.
