# Lawyer manual

Open Legal Workbench is a supervised legal-work operating system inside an isolated Hermes Desktop profile. It prepares and controls work; the lawyer remains responsible for client acceptance, conflicts, strategy, authorities, advice, approval, signature, delivery and filing.

## 1. Install and open

Use a dedicated root, never your home directory or another Hermes profile:

```sh
node scripts/olw-profile.mjs install --root "$HOME/.hermes-open-legal-workbench" --source "$PWD"
node scripts/olw-profile.mjs doctor --root "$HOME/.hermes-open-legal-workbench"
node scripts/olw-desktop.mjs launch-upstream --root "$HOME/.hermes-open-legal-workbench" \
  --hermes-source /path/to/hermes-agent --app-source /path/to/Hermes.app
node scripts/olw-desktop.mjs doctor-upstream --root "$HOME/.hermes-open-legal-workbench" \
  --hermes-source /path/to/hermes-agent --app-source /path/to/Hermes.app
```

`launch-upstream` pins the primary backend to `open-legal-workbench` before
opening the official app. Use the paths printed by the maintainer preflight for
your official Hermes installation.

Configure all six model slots explicitly with `olw configure-models`; no `auto` provider is accepted. Authenticate the selected model provider inside this isolated profile. Do not copy another profile's auth files.

For the OpenAI Codex provider, run Hermes itself against the named isolated
profile (replace the Python path with the one printed by the maintainer
preflight):

```sh
HERMES_HOME="$HOME/.hermes-open-legal-workbench" \
  /path/to/hermes-python -m hermes_cli.main \
  --profile open-legal-workbench auth add openai-codex --type oauth
```

Hermes prints an official device URL and one-time code. The lawyer must review
and complete that provider grant. This first grant is a bootstrap exception:
the agent-controlled internal Browser cannot run until a model is authenticated.
After authentication, all ordinary navigation and canaries return to the
profile's native `open_preview`/`read_preview` Browser pane and its scoped
receipts. Never satisfy this step by
copying `auth.json`, a refresh token or an ambient API key from another profile.

The profile intentionally disables `browser_exec` and Computer Use. Those
surfaces may start an external OS browser or bind to a browser profile outside
the legal Matter. If Hermes cannot show the page in its own **BROWSER** pane,
stop instead of falling back.

## 2. Initialize your firm

```sh
olw init --root "$HOME/.hermes-open-legal-workbench" \
  --firm-id frm_yourfirm01 --firm-name "Your Legal Practice" --jurisdiction XX-DEMO
```

Replace the fictional jurisdiction only after installing and approving your own jurisdiction pack. The distribution contains no substantive law, client template or production-ready legal form.

## 3. Add your knowledge and templates

Create private firm, jurisdiction, practice, product and template packs. Import places them in immutable quarantine; activation requires an exact, unexpired decision by a qualified human. Public/community/registry packs additionally require a trusted Ed25519 signature. Read [PACK-AUTHORING.md](PACK-AUTHORING.md).

### Optional Google Workspace onboarding

Local operation does not require Google. If your firm selects Workspace as its
single canonical backend, install the pinned connector, authorize only your own
account through `olw-google-auth.mjs`, and create the root using the two-step
`google-root-plan` / `google-root-create` flow. Review the exact action hash
before execution. Then run `bind-google` with the returned folder ID and
`google-doctor`. A successful doctor must read back both your exact principal
and that exact root. Never reuse another firm's OAuth client, `GOG_HOME`, Drive
folder or keyring.

Before authorization, run `olw stage-google-credentials --root <isolated-root>
--file <downloaded-desktop-oauth-json>`. This copies the validated Desktop OAuth
JSON into the profile's private `credentials/` directory with mode `0600`.
Pass only that staged path to the authorization wrapper. The wrapper rejects
alternate homes, direct access tokens, extra scopes and credential files outside
the profile. Never place the downloaded JSON in the repository clone.

## 4. Open a client and Matter

The required order is firm → client → conflict → engagement → Matter → Run. A Matter cannot open merely because a folder exists. Record:

- exact client identity and authorized contacts;
- conflict inputs, result, reviewer and timestamp;
- accepted engagement scope and exclusions;
- Matter purpose, jurisdiction, confidentiality and team;
- a new Run for each materially different instruction.

If conflict is pending, engagement is not accepted or identities disagree, stop. Never use another Matter as a convenient source.

Create a client record from a reviewed JSON file, then open the Matter from a
second file containing the exact qualified-human conflict and engagement
decisions:

```sh
olw create-client --root "$HOME/.hermes-open-legal-workbench" \
  --file ./my-client.json --actor-id lawyer-owner
olw open-matter --root "$HOME/.hermes-open-legal-workbench" \
  --file ./my-matter.json --actor-id lawyer-owner
olw list-clients --root "$HOME/.hermes-open-legal-workbench"
olw list-matters --root "$HOME/.hermes-open-legal-workbench" \
  --client-id cli_yourclient01
```

Use the synthetic files under `fixtures/synthetic/operator/` as field-shape
examples only. Do not copy their fictional decisions into a real Matter.

## 5. Ingest client material

Store the original unchanged. Extraction, OCR, summaries and fact tables are derivatives with lineage. Classify each statement as verified fact, inference, hypothesis, conflict, risk or missing information. Contacts, email and meeting transcripts are evidence inputs—not legal facts by themselves.

```sh
olw ingest-source --root "$HOME/.hermes-open-legal-workbench" \
  --scope-file ./scope.json --file ./client-original.pdf \
  --media-type application/pdf --source-name client-original.pdf \
  --observed-at 2031-02-03T10:00:00.000Z --actor-id intake-lawyer
```

The command rejects symlinks, stores a content-addressed immutable original and
returns its evidence ID and hash. Repeating the same source is idempotent.

## 6. Research

State the question, jurisdiction and as-of date. Prefer official primary authority, capture pinpoint and effective date, and connect each proposition to its source. `cannot_assess` is correct when authority, jurisdiction or currency cannot be proven. Never fill the gap from model memory.

## 7. Produce and review documents

The system builds a structured canonical document before rendering. Confirm parties, defined terms, clause dependencies, shared package values and unresolved placeholders. A reviewer different from the drafter examines substance, consistency, evidence, privacy and operational enforceability. HTML, DOCX and PDF are renderings of the reviewed model; visual polish does not prove legal correctness.

Prepare one operation JSON that references the original and reviewed canonical
document JSON files by paths relative to the operation file. Execute and inspect:

```sh
olw run-package --root "$HOME/.hermes-open-legal-workbench" \
  --file ./run-package.json --actor-id lawyer-owner
olw run-status --root "$HOME/.hermes-open-legal-workbench" \
  --scope-file ./scope.json
```

Both commands report the render directory. Repeating `run-package` with the
same exact scope and input returns the existing result; changing input under an
existing Run fails closed.

## 8. Approval and delivery

The normal terminal state is `awaiting-professional-approval`. A delivery plan may identify exact recipient, versions and message, but it has no authority to send or share. Material changes invalidate prior approval. Signature, filing, payment and destruction remain human acts. Google Workspace, if configured, still requires account/root readback and the exact executor gate.

Run `olw google-doctor --root "$HOME/.hermes-open-legal-workbench"` before
relying on any Workspace operation. OLW reads its generated `0600` keyring
secret from the isolated profile; no Keychain prompt or environment export is
required. A result from another gogcli home is invalid evidence.

## 9. Notes, history and recovery

Each transition has a version, note, event and receipt. Use Matter backup before risky migrations or updates. Updates preserve user-owned state and create recoverable backups; rollback restores distribution files without replacing client data. Do not edit ledgers by hand.

## 10. First safe exercise

Run the synthetic case described in [SYNTHETIC-CASE.md](../demo/SYNTHETIC-CASE.md). Confirm it ends at professional approval, creates two documents in four tracked formats and reports zero external effects. Only then begin authoring your private packs.
