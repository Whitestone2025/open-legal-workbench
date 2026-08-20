# License clearance — 0.1.0-rc.5

Decision: Apache-2.0 is the effective license for the independently authored
repository source and bundled synthetic fixtures in release candidate
`0.1.0-rc.5`. The same source clearance applies to the preserved `rc.1` and
`rc.2` tags, which are not promotable because their final clean-install gates
found a symlinked-entrypoint defect and a stale verifier marker respectively.

This decision does not license a lawyer's private packs, client material,
credentials, browser state, externally installed software or third-party
content. Each imported pack keeps its declared rights and still passes the
pack trust pipeline.

## Chain of title

The private predecessor inventory contained 558 candidate files and 536 unique
content hashes. Every candidate received one non-copy disposition: 268
`rewrite`, 169 `reimplement` and 121 `exclude`; direct-copy count was zero. The
private adjudication ledger has SHA-256
`69b68247a18544dbfad0150d4466c8557317f4a2eeaa4c81e2a7d2b085c6ec3`.
The ledger itself is not distributed because its paths and evidence belong to
the private system.

Publication verification compares every candidate repository file against the
536 predecessor hashes, rejects private identity and operational markers, and
rejects binaries and symlinks. Passing that verifier is mandatory for a release
candidate; it complements but does not replace contributor provenance.

## Included material

| Material | Rights basis | Release treatment |
| --- | --- | --- |
| repository source, contracts, schemas and manuals | independently authored | Apache-2.0 |
| synthetic fixtures and synthetic packs | independently authored | Apache-2.0; no legal authority |
| user-created packs and matter data | supplied by installing lawyer | excluded from source release; original rights retained |

## Third-party review

| Project | License | Relationship | Code or text included |
| --- | --- | --- | --- |
| Hermes Agent | MIT | externally installed runtime | no |
| gogcli | MIT | optional pinned external connector | no |
| Claude for Legal | Apache-2.0 | process-pattern reference only | no |
| legal-skills | GPL-3.0 | clean-room pattern reference only | no |
| LibreOffice | upstream terms | system PDF backend | no |
| Poppler | upstream terms | system visual-QA backend | no |

Because GPL-licensed source and text are not copied, linked, packaged or used as
a runtime dependency, they do not enter the released work. MIT external tools
are named in `NOTICE` and the CycloneDX SBOM. Their own distributions retain
their upstream licenses.

## Contribution and release controls

- Every contribution requires a Developer Certificate of Origin sign-off.
- Uncertain or private legal content is rejected from the repository and must
  use a lawyer-owned pack with a declared rights basis.
- `LICENSE`, `NOTICE`, this report, the deterministic SBOM, publication scan,
  source manifest, release checksums and provenance statement must all pass the
  release verifier.
- An annotated cryptographically signed tag identifies the reviewed candidate.
- General availability remains blocked until the clean-install canary passes.

Clearance recorded: 2026-08-19.
