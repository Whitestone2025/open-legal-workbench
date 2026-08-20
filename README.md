# Open Legal Workbench

Open Legal Workbench is a clean-room, supervised legal-operations distribution designed to run as an isolated Hermes profile. Its goal is to let a lawyer configure a firm, manage clients and matters, bring their own legal knowledge and templates, and prepare traceable work products without transferring professional judgment to the system.

## Current status

This repository contains the Apache-2.0 licensed `0.1.0-rc.1` Hermes distribution. It is a release candidate for evaluation, not a declaration that the system is ready for an unsupervised or live legal matter. General-availability publication remains gated on the final clean-install canary.

The bootstrap currently provides:

- an independent repository boundary;
- a neutral capability specification;
- governance and contribution policies;
- synthetic fixtures containing no real client or matter data;
- a publication scanner, deterministic bootstrap verifier and CI workflow;
- a neutral `distribution.yaml`, isolated launcher and lifecycle manager;
- verified install, integrity diagnosis, idempotent update, backup and rollback;
- an exact-scope Legal Control Plane with immutable versions and hash-chained events;
- exact approvals, deny-by-default policy, separate executors, readback and idempotent receipts.
- local content-addressed originals and artifact versions with an append-only matter ledger;
- reconstructible indexes, verified backups, reversible restore and read-only-source migration.
- 11 bounded role contracts, 39 progressively disclosed skills and eight idempotent supervised workflows;
- explicit raw-input isolation, independent review and qualified-human approval gates.
- five lawyer-owned pack types with quarantined import, exact activation and recoverable rollback;
- a canonical-first document factory for deterministic HTML and DOCX plus governed PDF conversion;
- stable anchors, semantic preservation, package-consistency checks, page floors and page-by-page visual QA.
- an isolated Hermes Desktop application contract with six explicit model slots and an observe-only internal Browser boundary.

## Development installation

Choose a new empty root for one firm. Do not point this command at an existing Hermes home.

```bash
node scripts/olw-profile.mjs install --root <isolated-root>
node scripts/olw-profile.mjs doctor --root <isolated-root>
<isolated-root>/profiles/open-legal-workbench/scripts/olw-hermes
```

On Windows use `scripts\\olw-hermes.cmd`; both platform wrappers use the same cross-platform Node launcher.

Initialize one new firm workspace, then import a lawyer-owned pack into quarantine:

```bash
scripts/olw init --root <isolated-root> --firm-id frm_example001 --firm-name "Example Practice" --jurisdiction XX-DEMO
scripts/olw import-pack --root <isolated-root> --source <pack-directory> --actor-id <operator-id>
scripts/olw verify-packs --root <isolated-root>
```

Import never activates content. Activation requires a separate, current qualified-human decision bound to the reported pack digest. See [PACKS.md](docs/architecture/PACKS.md).

Render the bundled synthetic document package after installing LibreOffice and Poppler:

```bash
node scripts/olw-render.mjs --input fixtures/synthetic/documents/professional-services-agreement.json --output ./out
node scripts/verify-document-factory.mjs ./out/canary
```

HTML and DOCX use Node.js only. PDF production requires `soffice`; page-by-page QA requires `pdfinfo`, `pdftotext` and `pdftoppm`. The renderer fails closed when those explicit backends are unavailable. See [DOCUMENT-FACTORY.md](docs/architecture/DOCUMENT-FACTORY.md).

Update and rollback are explicit and preserve user-owned state:

```bash
node scripts/olw-profile.mjs update --root <isolated-root> --source <repository>
node scripts/olw-profile.mjs rollback --root <isolated-root> --backup <backup-id>
```

Hermes 0.20.0 also recognizes the repository as a native profile distribution. The dedicated lifecycle manager remains the required development path because it enforces the stronger one-firm/one-home boundary and produces integrity receipts.

The supported interactive surface is a dedicated Hermes Desktop application. See [HERMES-DESKTOP-RUNTIME.md](docs/architecture/HERMES-DESKTOP-RUNTIME.md) for model configuration, Browser boundaries and desktop installation.

Google Workspace is optional and disabled until the lawyer binds an explicit account and Drive root. Its adapter is read-only/draft-only by default and requires exact approval, a separate executor, readback and receipts for controlled writes. See [GOOGLE-WORKSPACE.md](docs/architecture/GOOGLE-WORKSPACE.md).

The complete local operation—from firm/client/conflict/engagement through intake, research, drafting, independent review, render and delivery planning—is implemented as a replay-safe supervised run. See [FIRM-OPERATION.md](docs/architecture/FIRM-OPERATION.md).

The security baseline includes a threat model, private incident runbook, sensitive-data publication scan, deterministic CycloneDX SBOM, signed external-pack rules and a verifier proving roles and skills have no direct connector access. See [SECURITY.md](SECURITY.md).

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

## License

Repository source and bundled synthetic fixtures are licensed under Apache
License 2.0. Lawyer-owned packs retain their own rights and are not relicensed
by installation. External Hermes, `gogcli`, LibreOffice and Poppler components
are not vendored. See [LICENSE](LICENSE), [NOTICE](NOTICE) and the
[license clearance](docs/compliance/LICENSE-CLEARANCE.md).
