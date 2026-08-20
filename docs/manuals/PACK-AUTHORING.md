# Pack authoring

A pack carries firm configuration, jurisdiction guidance, practice guidance, product definitions or templates. It never grants connector authority and cannot make legal content “approved” by installing it.

## Structure

Each pack contains `manifest.json` and only declared files below `content/`. The manifest fixes pack ID/type/version, public or private usage, SPDX rights, provenance, compatible jurisdictions, dependencies, media type, byte count, SHA-256 and classification. Executable files, symlinks, traversal and undeclared files are rejected.

## Content rules

- Firm packs: configuration only.
- Jurisdiction packs: official-source indexes and reviewed guidance with as-of dates.
- Practice packs: issue maps and checklists, not client facts.
- Product packs: scope, inputs, outputs, gates and completeness rules.
- Template packs: structured templates and styles with placeholders and clause lineage.

Public packs require open redistribution rights. Client-authorized or owner-authored private material remains private. Public/community/registry distribution requires a trusted Ed25519 signature over the exact canonical manifest digest. The signature is separate from content and does not replace legal review.

## Trust flow

Import → immutable quarantine → file/hash/rights/signature/compatibility QA → exact digest decision by a qualified human → dependency check → activation. Re-import is idempotent. Rollback restores the displaced active pointer and preserves both versions.

Use synthetic fixtures for tests. Never commit real names, email, phones, identifiers, Drive IDs, URLs, credentials or legal files without documented rights and publication clearance.
