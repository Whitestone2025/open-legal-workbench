# Open Legal Workbench

[![CI](https://github.com/Whitestone2025/open-legal-workbench/actions/workflows/ci.yml/badge.svg)](https://github.com/Whitestone2025/open-legal-workbench/actions/workflows/ci.yml)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache--2.0-blue.svg)](LICENSE)
[![Node.js 22+](https://img.shields.io/badge/Node.js-22%2B-339933.svg)](package.json)
[![Hermes 0.20+](https://img.shields.io/badge/Hermes-0.20%2B-6f42c1.svg)](distribution.yaml)

**English** · [Español](README.es.md)

Open Legal Workbench is an open-source, clean-room legal operations system for an isolated [Hermes Agent](https://github.com/nousresearch/hermes-agent) profile. It helps a lawyer organize clients and matters, ingest evidence, conduct traceable research, draft and review document packages, and prepare controlled Workspace actions—while keeping legal judgment and every consequential approval with a qualified human.

It is a workbench for lawyers, not a source of legal advice. It includes no jurisdiction-specific law, client data, firm identity, private template, cloud account, OAuth credential, or authorization token.

> **Release status:** `0.1.0-rc.7` is a release candidate under final public-distribution audit. Use synthetic or non-production data until the published release and its installation evidence are available.

## Why Open Legal Workbench

Legal work is more than generating a document. A reliable system must preserve the source, identify the client and matter, distinguish facts from assumptions, track authority and provenance, enforce independent review, preserve versions, and stop before an unauthorized external effect.

Open Legal Workbench provides those operating controls as a portable Hermes profile that a lawyer can configure with their own clients, matters, sources, knowledge, templates, jurisdiction packs, practice packs, model providers, Google Workspace account and professional approval procedures.

## What it provides

- **Isolated Hermes distribution** — one firm, one profile root, with explicit install, doctor, update, backup and rollback.
- **Legal Control Plane** — exact firm/client/matter/run scope, deny-by-default policy, immutable artifacts, hash-chained events, current approvals, separate executors, readback and replay-safe receipts.
- **Complete matter lifecycle** — firm initialization, client intake, conflicts, engagement, matter opening, source ingestion, research, drafting, independent review, rendering and delivery planning.
- **11 bounded legal roles** — legal intelligence, secretarial operations, paralegal work, research, drafting, records, privacy, review and document production.
- **39 progressively disclosed skills** — atomic legal and operational capabilities loaded only when needed.
- **Eight supervised workflows** — repeatable state machines for firm setup, matters, documents, research, filing assembly, delivery and migrations.
- **Lawyer-owned pack system** — firm, jurisdiction, practice, product and template packs with immutable quarantine, rights checks, signatures, human activation and rollback.
- **Document factory** — canonical models and deterministic HTML/DOCX rendering, governed PDF conversion, stable anchors, package consistency and visual QA.
- **Local-first storage** — content-addressed originals, immutable versions, append-only ledgers, reconstructible indexes, verified backups and reversible migration.
- **Hermes Desktop experience** — explicit model slots and a scoped, observable internal Browser surface that stops before external effects.
- **Optional Google Workspace** — Drive, Docs, Sheets, Slides, Forms, Gmail, Calendar, Meet, Contacts, Tasks and Chat through a governed host-side executor.
- **Optional NemoClaw hardening** — an attested, fail-closed NVIDIA NemoClaw/OpenShell boundary for higher-risk deployments.
- **Supply-chain controls** — publication scanning, deterministic CycloneDX SBOM, signed public packs, reproducible archives and multiplatform CI.

## Safety model

```mermaid
flowchart LR
  U["Qualified lawyer"] -->|instructions and approvals| H["Isolated Hermes profile"]
  H --> C["Legal Control Plane"]
  C --> S["Matter-scoped storage"]
  C --> D["Document factory"]
  C --> P["Lawyer-owned packs"]
  C -->|prepared action| A["Approval gateway"]
  A -->|exact current approval| E["Separate host executor"]
  E -->|readback and receipt| C
  E -. optional .-> G["Google Workspace"]
  N["NemoClaw / OpenShell"] -. optional sandbox .-> H
```

The system may organize evidence, prepare research and draft work product. It may not replace the lawyer responsible for advice, strategy, conflicts decisions, professional review, approval, signature, delivery or filing.

External effects are denied by default. An approval never executes its own action. Google credentials remain in private host state and are never bundled with the repository or passed into the NemoClaw agent sandbox.

Read the [threat model](docs/security/THREAT-MODEL.md), [security policy](SECURITY.md) and [legal disclaimer](DISCLAIMER.md) before evaluating the system with real information.

## Requirements

### Core

- Node.js 22 or newer.
- Hermes Agent 0.20.0 or a compatible newer version.
- Git for installation from source.

### Optional document backends

- LibreOffice (`soffice`) for PDF conversion.
- Poppler (`pdfinfo`, `pdftotext`, `pdftoppm`) for page-by-page PDF inspection.

### Optional integrations

- A lawyer-owned Google Cloud Desktop OAuth client and Google Workspace account for the Google adapter.
- NVIDIA NemoClaw/OpenShell for reinforced sandbox mode. NemoClaw is alpha and is not installed automatically.

## Quick start

Clone the repository and choose a new, empty root. Never point the installer at an existing Hermes home.

```bash
git clone https://github.com/Whitestone2025/open-legal-workbench.git
cd open-legal-workbench

node scripts/olw-profile.mjs install --root ./olw-home
node scripts/olw-profile.mjs doctor --root ./olw-home
```

Initialize a firm workspace:

```bash
scripts/olw init \
  --root ./olw-home \
  --firm-id frm_example001 \
  --firm-name "Example Legal Practice" \
  --jurisdiction XX-DEMO
```

Launch the isolated Hermes profile:

```bash
./olw-home/profiles/open-legal-workbench/scripts/olw-hermes
```

On Windows, use `olw-home\profiles\open-legal-workbench\scripts\olw-hermes.cmd`.

## Run the synthetic demonstration

The bundled fixtures contain no substantive law, real client data or reusable legal decision. They are designed to prove lifecycle behavior safely.

```bash
npm run demo
npm run operation:canary
```

The supervised demonstration runs the complete local lifecycle and stops at professional approval with zero external effects. See the [synthetic-case walkthrough](docs/demo/SYNTHETIC-CASE.md).

## Operate a client and matter

Create reviewed JSON inputs from the synthetic examples, then use the public lawyer surface:

```bash
scripts/olw create-client --root ./olw-home --file ./fixtures/synthetic/operator/client.json --actor-id usr_lawyer001
scripts/olw open-matter --root ./olw-home --file ./fixtures/synthetic/operator/matter.json --actor-id usr_lawyer001
scripts/olw ingest-source --root ./olw-home --scope-file ./fixtures/synthetic/operator/scope.json --file ./fixtures/synthetic/operator/source.txt --media-type text/plain --source-name synthetic-source --observed-at 2026-01-01T00:00:00Z --actor-id usr_lawyer001
scripts/olw run-package --root ./olw-home --file ./fixtures/synthetic/operator/run-package.json --actor-id usr_lawyer001
scripts/olw run-status --root ./olw-home --scope-file ./fixtures/synthetic/operator/scope.json
```

The commands fail closed when scope, conflicts, engagement, source binding, review or approval is missing. See the [lawyer manual](docs/manuals/LAWYER-MANUAL.md) and [firm-operation contract](docs/architecture/FIRM-OPERATION.md).

## Bring your own legal content

Open Legal Workbench does not ship substantive law or production templates. Import a lawyer-owned pack into immutable quarantine:

```bash
scripts/olw import-pack --root ./olw-home --source ./my-pack --actor-id usr_lawyer001
scripts/olw verify-packs --root ./olw-home
```

Import does not activate content. Activation requires a separate, current qualified-human decision bound to the exact pack digest. Public/community packs also require a trusted Ed25519 signature. Start with the [pack architecture](docs/architecture/PACKS.md) and [pack-authoring guide](docs/manuals/PACK-AUTHORING.md).

## Generate documents

HTML and DOCX require only Node.js. PDF conversion and visual inspection require the optional backends listed above.

```bash
node scripts/olw-render.mjs \
  --input fixtures/synthetic/documents/professional-services-agreement.json \
  --output ./out

node scripts/verify-document-factory.mjs ./out/canary
```

The factory validates placeholders, shared values, stable anchors, page floors and cross-document consistency. Details are in [DOCUMENT-FACTORY.md](docs/architecture/DOCUMENT-FACTORY.md).

## Optional Google Workspace

Google is disabled until the installing lawyer supplies and authorizes their own account. No maintainer account, OAuth file, token or key is part of this repository or release.

```bash
scripts/olw install-google-connector --root ./olw-home
scripts/olw stage-google-credentials --root ./olw-home --file ./private/google-desktop-oauth.json
scripts/olw bind-google --root ./olw-home --account lawyer@example.invalid --drive-root-id your-private-root-id
scripts/olw google-doctor --root ./olw-home
```

The OAuth file is validated and staged as private mode-`0600` profile state. The adapter is read-only/draft-only by default; send, share, join, filing and similar effects remain behind exact approval and a separate executor. See [GOOGLE-WORKSPACE.md](docs/architecture/GOOGLE-WORKSPACE.md).

## Optional NemoClaw/OpenShell hardening

The reinforced mode is based on the external Apache-2.0 [NVIDIA NemoClaw](https://github.com/NVIDIA/NemoClaw) project. Open Legal Workbench pins a reviewed signed revision, does not vendor or auto-install NemoClaw, and never interprets the mere presence of a binary as proof that the sandbox is secure.

```bash
scripts/olw security-doctor --root ./olw-home --mode nemoclaw
```

Production-ready reinforced mode requires a matching private attestation for gateway credential custody, L7 egress policy, restricted mounts, capability controls and the relevant Linux or macOS boundary. If any control is absent, the doctor reports `not-installed`, `unsupported` or `degraded`. See [NEMOCLAW-HARDENING.md](docs/security/NEMOCLAW-HARDENING.md).

## Update and rollback

Distribution files and lawyer-owned state have separate ownership. Updates preserve authentication, packs, sessions, client/matter data and documents.

```bash
node scripts/olw-profile.mjs update --root ./olw-home --source ./open-legal-workbench
node scripts/olw-profile.mjs rollback --root ./olw-home --backup your-backup-id
```

## Repository layout

| Path | Purpose |
| --- | --- |
| `roles/` | Eleven bounded professional role contracts |
| `skills/` | Thirty-nine progressively disclosed legal and system skills |
| `workflows/` | Eight supervised, replay-safe workflows |
| `contracts/` | Authority, lifecycle, connector, storage and security contracts |
| `schemas/` | Machine-verifiable records and input/output boundaries |
| `runtime/` | Control plane, storage, document, Hermes, connector and security runtimes |
| `packs/` | Synthetic examples of the five lawyer-owned pack types |
| `fixtures/synthetic/` | Non-production inputs and expected behavior |
| `docs/` | Architecture, manuals, decisions, security and audit evidence |
| `scripts/` | CLI, profile lifecycle, canaries, scanners and release verification |
| `tests/` | Deterministic positive and negative test suite |

## Development and verification

There are no npm runtime or development dependencies in the release baseline.

```bash
npm test
npm run test:core
npm run test:render
npm run scan
npm run sbom:check
npm run security:verify
npm run docs:verify
npm run release:verify
```

The complete gate is:

```bash
npm run verify
git diff --check
```

CI runs the core suite on Ubuntu, macOS and Windows with Node.js 22 and 24. The governed render/release job adds LibreOffice and Poppler, runs the complete verification, and builds a reproducible release archive.

## Documentation

- [Lawyer manual](docs/manuals/LAWYER-MANUAL.md)
- [Maintainer guide](docs/manuals/MAINTAINER-GUIDE.md)
- [Troubleshooting](docs/manuals/TROUBLESHOOTING.md)
- [Architecture index](docs/architecture/README.md)
- [Hermes Desktop runtime](docs/architecture/HERMES-DESKTOP-RUNTIME.md)
- [Legal Control Plane](docs/architecture/LEGAL-CONTROL-PLANE.md)
- [Local storage](docs/architecture/LOCAL-STORAGE.md)
- [Google Workspace](docs/architecture/GOOGLE-WORKSPACE.md)
- [NemoClaw hardening](docs/security/NEMOCLAW-HARDENING.md)
- [Goal-completion audit](docs/audits/GOAL-COMPLETION-AUDIT.md)

## Contributing

Contributions are welcome when they preserve clean-room provenance, client/matter isolation, human-only professional authority and the distribution/state boundary. Read [CONTRIBUTING.md](CONTRIBUTING.md), sign commits under the [Developer Certificate of Origin](DCO.md), and run the complete verification gate before opening a pull request.

Do not submit client information, credentials, private templates, copied third-party material or unsupported legal claims.

## Security

Do not open a public issue containing credentials, personal data, confidential documents or exploit details. Follow the private-reporting procedure in [SECURITY.md](SECURITY.md). Operational incidents should use the evidence-preserving [incident-response runbook](docs/security/INCIDENT-RESPONSE.md).

## License

Open Legal Workbench source and bundled synthetic fixtures are licensed under the [Apache License 2.0](LICENSE). Lawyer-owned packs retain their own rights and are not relicensed by installation.

Hermes Agent, `gogcli`, NVIDIA NemoClaw, LibreOffice, Poppler and Node.js are external components and are not vendored. Review [NOTICE](NOTICE), the [license-clearance record](docs/compliance/LICENSE-CLEARANCE.md) and the [CycloneDX SBOM](sbom.cdx.json).

## Acknowledgments

Open Legal Workbench builds on the extensibility of [Hermes Agent](https://github.com/nousresearch/hermes-agent), uses the optional [gogcli](https://github.com/openclaw/gogcli) Google Workspace boundary, and supports optional sandbox hardening through [NVIDIA NemoClaw](https://github.com/NVIDIA/NemoClaw).
