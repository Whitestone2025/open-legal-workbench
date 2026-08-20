# ADR-0005 — Quarantined versioned packs

- Status: accepted
- Date: 2026-08-19

## Decision

Firm, jurisdiction, practice, product and template content enters the workbench only as a versioned pack with an exact content manifest. Import copies a read-only source into user-owned quarantine and verifies the complete file set, SHA-256 hashes, byte counts, declared rights and structural quality. Symlinks, traversal, undeclared files and overlapping source/destination roots fail closed.

Passing machine checks does not establish legal correctness. Activation requires an exact qualified-human decision bound to the pack digest. The active pointer is versioned; replacing or rolling back an activation preserves displaced state and appends a hash-chained receipt.

Public packs require an affirmative redistribution right. Private packs may remain non-redistributable when the lawyer declares an owner-authored, permission or client-authorized rights basis. No private pack becomes part of the open-source distribution.

## Consequences

- Lawyers can bring their own content without making it canonical on import.
- Pack bytes never acquire tool authority or execute instructions.
- Activation and rollback are reproducible and recoverable.
- Structural QA is not legal review, legal advice or product approval.
