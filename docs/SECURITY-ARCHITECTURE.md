# Security Architecture

Open Legal Workbench implements defense-in-depth security with multiple isolation layers.

## Credential Isolation

### Environment Policy

The `environment-policy.mjs` module filters sensitive environment variables before passing them to Hermes processes:

- `OLW_GOG_KEYRING_PASSWORD` - Google Workspace keyring password
- `GOOGLE_APPLICATION_CREDENTIALS` - Google service account credentials
- `GOOGLE_CLIENT_SECRET` - OAuth client secret
- `GOOGLE_CLIENT_ID` - OAuth client ID
- `GOOGLE_REFRESH_TOKEN` - OAuth refresh token

### PATH Filtering

Directories containing `gog` binaries are automatically removed from PATH to prevent credential leakage.

## Host-State Separation

### Design Principle

Google credentials and state live outside the Hermes profile in `~/.config/olw-host/`, ensuring Hermes cannot access them directly.

### Components

- **host-state.mjs** - Manages isolated state storage
- **host-executor.mjs** - Executes Google operations with grants and receipts
- **provider-auth.mjs** - Isolated authentication per provider

### Grant System

Google operations require explicit grants with:
- Action hash binding
- Account binding
- Expiration time
- Idempotency tracking

## NemoClaw Attestation

### Purpose

NemoClaw provides sandbox attestation for automated Google operations, ensuring they run in a verified secure environment.

### Enforcement

Without valid attestation, automatic Google operations fail with `GOOGLE_HARDENING_REQUIRED`.

## Migration Safety

### RC.7 to RC.8

The migration system:
1. Detects legacy Google state in profile
2. Creates backup before migration
3. Moves state to host directory
4. Provides reversible migration

## Provider Isolation

### Separate Authentication

Each provider (Google, Microsoft, etc.) has isolated authentication:
- Stored in `state/providers/<provider>-auth.json`
- Mode 0600 permissions
- No shared authentication

## Backend Discovery

### Portable Detection

Automatically discovers LibreOffice and Poppler across platforms:

**LibreOffice paths:**
- macOS: `/Applications/LibreOffice.app/Contents/MacOS/soffice`
- Linux: `/usr/bin/soffice`
- Windows: `C:\Program Files\LibreOffice\program\soffice.exe`

**Poppler tools:**
- `pdftotext`, `pdftoppm`, `pdfinfo`
- Searched in PATH and known locations

## Security Verification

### Doctor Script

```bash
node scripts/doctor.mjs ./my-firm
```

Checks:
1. Environment isolation
2. Provider authentication
3. NemoClaw attestation
4. Google state migration
5. Prepare-only mode

### Publication Scanner

```bash
node scripts/scan-publication.mjs .
```

Scans for:
- Credential leakage
- Absolute user paths
- Private identifiers
- Sensitive patterns

## Best Practices

1. **Never commit credentials** - Use environment variables or host-state
2. **Verify with doctor** - Run before and after configuration changes
3. **Use grants** - Never execute Google operations without explicit grants
4. **Check attestation** - Ensure NemoClaw is configured for automation
5. **Monitor migrations** - Review backup before completing migration
6. **Isolate providers** - Keep authentication separate per service

## Incident Response

See [INCIDENT-RESPONSE.md](./security/INCIDENT-RESPONSE.md) for security incident procedures.
