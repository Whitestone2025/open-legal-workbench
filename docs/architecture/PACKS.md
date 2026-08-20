# Versioned packs and onboarding

Packs let each lawyer supply firm configuration, jurisdictions, practice guidance, products and templates without modifying the distribution or mixing content with another firm.

## Pack types

- `firm` — one firm's neutral configuration and policies;
- `jurisdiction` — authority indexes and jurisdiction guidance;
- `practice` — issue taxonomies and practice guidance;
- `product` — document requirements and package graphs;
- `template` — canonical templates and styles.

A pack has one `manifest.json` and an exact set of files below `content/`. The manifest declares identity, semantic version, usage mode, rights, provenance, compatibility, exact dependencies, hashes, byte counts, media types and classifications. Executable files are forbidden.

## Trust pipeline

Import is a read-only-source operation:

1. validate identity, manifest shape, paths and source segregation;
2. copy to an isolated staging directory;
3. verify the exact file set, bytes and hashes;
4. verify public redistribution rights or a private rights basis;
5. perform structural and media readability QA;
6. promote the copy to content-addressed, read-only quarantine;
7. append hash-chained receipts for every passed stage.

Machine QA does not validate legal correctness. Pack content remains data and receives no tool authority.

## Activation

Activation requires an unexpired qualified-human decision containing the exact pack digest. Every declared dependency must already be active at the exact version. The manager records the human decision separately, writes a versioned activation record, preserves the prior pointer and verifies readback before recording activation.

Rollback is allowed only for the current activation and also requires a qualified human. It preserves the displaced pointer in recovery and restores the prior active version or an explicit inactive state.

## Commands

```bash
scripts/olw init --root <isolated-root> --firm-id <firm-id> --firm-name <name> --jurisdiction <code>
scripts/olw import-pack --root <isolated-root> --source <directory> --actor-id <operator-id>
scripts/olw activate-pack --root <isolated-root> --pack-digest <sha256> --actor-id <lawyer-id> --decision-id <id> --decided-at <iso-time> --expires-at <iso-time>
scripts/olw rollback-pack --root <isolated-root> --pack-id <pack-id> --activation-id <id> --actor-id <lawyer-id>
scripts/olw verify-packs --root <isolated-root>
```

The bundled synthetic suite demonstrates all five pack types and contains no production legal authority or templates.
