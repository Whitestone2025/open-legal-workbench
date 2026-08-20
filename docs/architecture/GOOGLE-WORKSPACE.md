# Optional Google Workspace connector

Google Workspace is an optional adapter, not a hidden dependency and not a second canonical backend. A firm selects either local storage or Google Workspace as canonical. Migration between them requires export, manifest, readback and a receipt.

## Ownership boundary

The installing lawyer owns the Google Cloud project, OAuth client, account, Drive root and keyring password. The distribution ships no account, tenant, root ID, refresh token, client secret or production default. Configuration is stored in the isolated profile; the password is injected only through the environment named by `keyring.passwordEnv`.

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

Create a user-owned JSON file matching `schemas/connectors/google-workspace.schema.json`, then run:

```sh
olw configure-google --root "$OLW_ISOLATED_ROOT" --file ./google-workspace.json
```

The command is idempotent for an identical binding and refuses to overwrite a different account/root. Supply `OLW_GOG_KEYRING_PASSWORD` only at launch. Authorization remains an explicit user action against the user's own Cloud project.

## Verify without Google

```sh
npm run google:canary
```

The synthetic canary checks release pins, all policy surfaces, account/root guards, no-send flags, exact approval, separate executor, readback and replay. It makes zero live Google calls and uses zero credentials.
