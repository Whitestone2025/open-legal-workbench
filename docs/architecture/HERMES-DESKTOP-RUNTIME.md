# Hermes Desktop runtime

Open Legal Workbench runs through Hermes Desktop, not in a shared Hermes profile and not through an external browser as its operating surface. Hermes state, subprocess home, Browser sessions, local workspace, model choices and receipts all live under one explicit isolated root.

## Isolation boundary

For an isolated root such as `~/.hermes-open-legal-workbench`, the installer owns only:

- `profiles/open-legal-workbench` for the Open Legal Workbench Hermes profile;
- `desktop/user-data` for Electron state; and
- `backups` for recoverable distribution updates.

The portable default mounts an official, immutable Hermes Desktop bundle and points it at the isolated state root. This avoids redistributing or duplicating a large upstream application and is safe because the application code is not the state boundary. A packager may optionally create `desktop/Open Legal Workbench.app`; that mode preserves the upstream payload hash, keeps Electron's technical `CFBundleName` so helper apps resolve, assigns a separate bundle identity and signs the copy.

The app receives `HERMES_HOME`, `HOME`, `HERMES_DESKTOP_USER_DATA_DIR`, `HERMES_DESKTOP_HERMES_ROOT` and `HERMES_DESKTOP_CWD` explicitly. It never searches a global Hermes home or another profile. In optional copy mode, the official application payload remains byte-identical; only the safe metadata above changes, followed by ad-hoc signing and payload hash verification.

## Model slots

Before launch, the lawyer configures exactly six slots in `local/model-slots.json`: `primary`, `research`, `review`, `fast`, `vision` and `goal_judge`. Each slot requires an explicit provider and model. Provider `auto`, embedded credentials, extra fields and missing slots fail closed. The launcher maps these values to Hermes' main and auxiliary model settings. Every workflow run records the effective provider and model in a scoped hash-chained receipt. There is no silent fallback.

The configuration file contains no credentials. Provider authentication remains user-owned Hermes state.

## Internal Browser

Browser sessions are bound to one firm, client, matter, run and purpose. Their state is stored under `browser/sessions/<session-id>`. Read-only navigation, reading, captures and opening artifacts inside the isolated workspace are allowed. Query strings and fragments are not persisted in receipts.

The Browser policy stops `submit`, `send`, `sign`, `share`, `pay`, `publish`, `upload` and `delete` before execution. A later controlled executor may implement an approved effect, but only after an exact qualified-human approval and with post-effect readback. Browser observation never becomes authority to act.

## Installation sequence

1. Install the profile with `node scripts/olw-profile.mjs install --root <isolated-root>`.
2. Initialize the synthetic or firm workspace with `olw init`.
3. Create a six-slot JSON file matching `schemas/hermes/model-slots.schema.json` and run `olw configure-models --root <isolated-root> --file <file>`.
4. Run `olw-desktop doctor-upstream --root <isolated-root> --app-source <official-Hermes.app> --hermes-source <official-Hermes-source>`.
5. Launch with `olw-desktop launch-upstream` and the same arguments. Optional distributors may use `install`, `doctor` and `launch` to create a separately identified application copy.

The profile Browser and file preview are the only supported interactive surfaces for this runtime.
