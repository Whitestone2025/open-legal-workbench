# Optional Google Workspace connector

Google Workspace is an optional adapter, not a hidden dependency and not a second canonical backend. A firm selects either local storage or Google Workspace as canonical. Migration between them requires export, manifest, readback and a receipt.

## Ownership boundary

The installing lawyer owns the Google Cloud project, OAuth client, account and Drive root. The distribution ships no account, tenant, root ID, refresh token, client secret or production default. Configuration is stored in the isolated profile. On first configuration or authorization, OLW generates a random keyring password at `profiles/open-legal-workbench/state/secrets/google-keyring-password`, restricts it to the local user (`0600`) and injects it only into the isolated `gog` subprocess. The value is never printed, committed or copied to another profile.

`gogcli` remains an external MIT dependency. Version 0.37.0, its tag commit and the official SHA-256 checksums for six release archives are pinned in `integrations/google-workspace/gogcli-release.json`. Installation must verify the selected archive before extraction. The binary is not vendored.

## Authority layers

1. `readonly` forces explicit account, `--readonly`, `--gmail-no-send`, `--no-input` and JSON output.
2. `prepare` creates an immutable scoped action and content hash; it does not call Google.
3. `executor` requires the exact approved hash, a different actor, account/root readback, typed execution, verified result readback and one idempotent receipt.
4. Admin and generic Discovery writes are disabled in version 1.

Gmail is draft-only. Send, Calendar response and Meet join remain human-only. Drive sharing, Calendar invitations, Meet creation and Chat delivery are external effects and cannot be reached from a role or skill directly.

## Surfaces

The exact policy matrix covers Gmail, Drive, Docs, Sheets, Slides, Forms, Calendar, Meet, Contacts, Tasks and Chat. Contacts, messages, meeting material and transcripts are evidence inputs only; they never become legal facts without the normal intake and review pipeline.

## Configure

Install the pinned connector directly into the isolated root. The command detects
the supported OS/architecture pair, downloads only the named upstream release,
verifies its declared SHA-256 before extraction, checks version plus commit and
replays without another download when the exact binary is already present:

```sh
olw install-google-connector --root "$OLW_ISOLATED_ROOT"
```

Authorization remains an explicit user action against the user's own Cloud
project. First stage the downloaded **Desktop app** OAuth JSON into the
user-owned `credentials/` directory. Staging validates its structure, writes
mode `0600`, returns only a SHA-256 digest and refuses silent replacement:

```sh
olw stage-google-credentials --root "$OLW_ISOLATED_ROOT" \
  --file "$HOME/Downloads/google-oauth-desktop.json"
```

Run only the restricted onboarding wrapper, which exposes an allowlisted subset
of `gog auth` and cannot reach Drive, Gmail or other operational commands. It
rejects `--home`, access-token injection, command-enablement overrides, remote
callback material, extra scopes and every credential path except the staged
private file:

```sh
node "$OLW_ISOLATED_ROOT/profiles/open-legal-workbench/scripts/olw-google-auth.mjs" \
  --root "$OLW_ISOLATED_ROOT" -- auth setup \
  --credentials "$OLW_ISOLATED_ROOT/profiles/open-legal-workbench/credentials/google-oauth-client.json" \
  --services gmail,calendar,chat,drive,docs,slides,contacts,tasks,sheets,people,forms,meet
node "$OLW_ISOLATED_ROOT/profiles/open-legal-workbench/scripts/olw-google-auth.mjs" \
  --root "$OLW_ISOLATED_ROOT" -- auth add lawyer@example.com \
  --services gmail,calendar,chat,drive,docs,slides,contacts,tasks,sheets,people,forms,meet
```

The OAuth client JSON remains lawyer-owned private state and must not be added to
the repository. The downloaded source remains the lawyer's responsibility after
staging and must never be placed in the clone. The wrapper uses the isolated
`GOG_HOME`, file backend and minimal environment; it never reuses global `gog`,
gcloud, Keychain or another Hermes profile.

Create the private Drive root through an exact two-phase action. The plan makes
no Google call. Review its account, name, parent and action hash, then provide
that exact hash to the executor command:

```sh
olw google-root-plan --account lawyer@example.com \
  --name "Open Legal Workbench Private Root"
olw google-root-create --root "$OLW_ISOLATED_ROOT" \
  --account lawyer@example.com --name "Open Legal Workbench Private Root" \
  --approved-hash <exact-plan-hash> --executor <human-operator-id>
```

The executor verifies the isolated account, searches My Drive root for exactly
one matching private folder, creates only when absent, reads the result back and
writes a `0600` receipt. Ambiguity fails closed; replay creates no second folder.

Finally bind the returned root ID. All implementation paths and keyring settings
are derived inside the isolated profile:

```sh
olw bind-google --root "$OLW_ISOLATED_ROOT" \
  --account lawyer@example.com --drive-root-id <returned-private-folder-id>
```

`configure-google --file` remains available for reviewed automation using
`schemas/connectors/google-workspace.schema.json`, but it is not required for
normal onboarding. Both binding commands are idempotent for an identical
account/root, initialize the isolated file-keyring secret and refuse to
overwrite a different binding.

After authorizing that exact account into the isolated file keyring, verify both
the principal and the selected Drive root with live, read-only calls:

```sh
olw google-doctor --root "$OLW_ISOLATED_ROOT"
```

The doctor never falls back to another gogcli home. It requires the configured
account exactly once in the isolated keyring and then performs account and Drive
root readback before reporting success. It loads the generated password directly
from private profile state; no password prompt or shell export is required.

## Verify without Google

```sh
npm run google:canary
npm run onboarding:canary
```

The synthetic canary checks release pins, all policy surfaces, account/root guards, no-send flags, exact approval, separate executor, readback and replay. It makes zero live Google calls and uses zero credentials.

The neutral onboarding canary additionally performs a fresh profile install,
downloads the pinned upstream connector, proves that the isolated keyring
inherits zero accounts, stages only a synthetic credential in private state,
expects `GOOGLE_ACCOUNT_NOT_AUTHORIZED` before opt-in and verifies that update
preserves both the staged file and keyring secret. It also creates zero external
Workspace objects.
