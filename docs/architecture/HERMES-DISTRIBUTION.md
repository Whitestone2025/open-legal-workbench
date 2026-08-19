# Hermes distribution architecture

## Layout

```text
isolated-root/
├── backups/                         # distribution snapshots only
└── profiles/
    ├── open-legal-workbench/        # this installation
    │   ├── .olw-install.json        # integrity manifest
    │   ├── home/                    # subprocess HOME, user-owned
    │   ├── local/                   # firm configuration, user-owned
    │   ├── workspace/               # clients and matters, user-owned
    │   ├── browser/                 # Browser state, user-owned
    │   └── distribution files
    └── any-other-profile/           # never read or modified
```

## Lifecycle

- `install` validates the source, creates only the selected profile and user directories, copies enumerated distribution files and records their hashes.
- `doctor` verifies ownership boundaries, hashes, required directories, launcher availability and the absence of a root-level authentication fallback.
- `update` snapshots the current distribution, applies a new enumerated source and leaves user-owned paths untouched.
- `rollback` creates a safety snapshot and restores an exact prior distribution snapshot without restoring or replacing credentials or work data.

## Commands

```bash
node scripts/olw-profile.mjs install --root <isolated-root>
node scripts/olw-profile.mjs doctor --root <isolated-root>
node scripts/olw-profile.mjs update --root <isolated-root> --source <repository>
node scripts/olw-profile.mjs rollback --root <isolated-root> --backup <backup-id>
```

Launch the installed profile with `scripts/olw-hermes` on POSIX systems or `scripts\\olw-hermes.cmd` on Windows. Both wrappers delegate to the same Node launcher, which fixes `HERMES_HOME` and `HOME` before starting Hermes.

The lifecycle manager emits JSON suitable for receipts and automated verification. It never prints credential contents.
