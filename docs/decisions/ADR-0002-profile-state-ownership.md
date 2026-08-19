# ADR-0002 — Isolated profile and state ownership

- Status: accepted
- Date: 2026-08-19

## Decision

One installation represents one firm and lives under an explicit isolated root. Its executable Hermes profile is `profiles/open-legal-workbench`. The launcher sets both `HERMES_HOME` and the subprocess `HOME` to locations inside that profile; it never falls back to a global Hermes home.

The distribution may replace only files expanded from `runtime/profile/distribution-files.json`. Authentication, configuration overrides, sessions, memories, logs, Browser state, clients, matters, documents, private packs and private templates are user-owned and survive install, update and rollback.

Every update first creates a content-addressed backup of the currently installed distribution files. Rollback restores only those files and preserves user-owned state. Operations reject symlinks and broad roots, and never traverse outside the selected profile.

## Consequences

- Two firms require two isolated roots rather than a tenant selector sharing credentials.
- Update cannot silently adopt newly discovered files as distribution-owned.
- Other Hermes profiles are outside the installer's authority and must remain byte-for-byte unchanged in lifecycle tests.
- Connector credentials are configured after installation and are never part of the repository or backup bundle.
