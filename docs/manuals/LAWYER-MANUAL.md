# Lawyer manual

Open Legal Workbench is a supervised legal-work operating system inside an isolated Hermes Desktop profile. It prepares and controls work; the lawyer remains responsible for client acceptance, conflicts, strategy, authorities, advice, approval, signature, delivery and filing.

## 1. Install and open

Use a dedicated root, never your home directory or another Hermes profile:

```sh
node scripts/olw-profile.mjs install --root "$HOME/.hermes-open-legal-workbench" --source "$PWD"
node scripts/olw-profile.mjs doctor --root "$HOME/.hermes-open-legal-workbench"
node scripts/olw-desktop.mjs doctor-upstream --root "$HOME/.hermes-open-legal-workbench"
node scripts/olw-desktop.mjs launch-upstream --root "$HOME/.hermes-open-legal-workbench"
```

Configure all six model slots explicitly with `olw configure-models`; no `auto` provider is accepted. Authenticate the selected model provider inside this isolated profile. Do not copy another profile's auth files.

## 2. Initialize your firm

```sh
olw init --root "$HOME/.hermes-open-legal-workbench" \
  --firm-id frm_yourfirm01 --firm-name "Your Legal Practice" --jurisdiction XX-DEMO
```

Replace the fictional jurisdiction only after installing and approving your own jurisdiction pack. The distribution contains no substantive law, client template or production-ready legal form.

## 3. Add your knowledge and templates

Create private firm, jurisdiction, practice, product and template packs. Import places them in immutable quarantine; activation requires an exact, unexpired decision by a qualified human. Public/community/registry packs additionally require a trusted Ed25519 signature. Read [PACK-AUTHORING.md](PACK-AUTHORING.md).

## 4. Open a client and Matter

The required order is firm → client → conflict → engagement → Matter → Run. A Matter cannot open merely because a folder exists. Record:

- exact client identity and authorized contacts;
- conflict inputs, result, reviewer and timestamp;
- accepted engagement scope and exclusions;
- Matter purpose, jurisdiction, confidentiality and team;
- a new Run for each materially different instruction.

If conflict is pending, engagement is not accepted or identities disagree, stop. Never use another Matter as a convenient source.

## 5. Ingest client material

Store the original unchanged. Extraction, OCR, summaries and fact tables are derivatives with lineage. Classify each statement as verified fact, inference, hypothesis, conflict, risk or missing information. Contacts, email and meeting transcripts are evidence inputs—not legal facts by themselves.

## 6. Research

State the question, jurisdiction and as-of date. Prefer official primary authority, capture pinpoint and effective date, and connect each proposition to its source. `cannot_assess` is correct when authority, jurisdiction or currency cannot be proven. Never fill the gap from model memory.

## 7. Produce and review documents

The system builds a structured canonical document before rendering. Confirm parties, defined terms, clause dependencies, shared package values and unresolved placeholders. A reviewer different from the drafter examines substance, consistency, evidence, privacy and operational enforceability. HTML, DOCX and PDF are renderings of the reviewed model; visual polish does not prove legal correctness.

## 8. Approval and delivery

The normal terminal state is `awaiting-professional-approval`. A delivery plan may identify exact recipient, versions and message, but it has no authority to send or share. Material changes invalidate prior approval. Signature, filing, payment and destruction remain human acts. Google Workspace, if configured, still requires account/root readback and the exact executor gate.

## 9. Notes, history and recovery

Each transition has a version, note, event and receipt. Use Matter backup before risky migrations or updates. Updates preserve user-owned state and create recoverable backups; rollback restores distribution files without replacing client data. Do not edit ledgers by hand.

## 10. First safe exercise

Run the synthetic case described in [SYNTHETIC-CASE.md](../demo/SYNTHETIC-CASE.md). Confirm it ends at professional approval, creates two documents in four tracked formats and reports zero external effects. Only then begin authoring your private packs.
