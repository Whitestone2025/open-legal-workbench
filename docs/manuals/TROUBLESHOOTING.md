# Troubleshooting

| Symptom | Meaning | Safe action |
|---|---|---|
| `PROFILE_NOT_INSTALLED` | wrong root or incomplete install | run profile doctor; do not point at another profile |
| model slot missing/`auto` | routing is ambiguous | configure all six provider/model pairs |
| `CONFLICT_NOT_CLEARED` | client gate is incomplete | obtain an exact qualified-human decision |
| `ENGAGEMENT_NOT_ACCEPTED` | scope has no accepted engagement | record acceptance and exclusions |
| `OPERATION_INPUT_CONFLICT` | same Run received material drift | open a new Run or versioned continuation |
| `cannot_assess` | authority cannot be proven | obtain jurisdiction/source/date; do not invent an answer |
| `PACK_SIGNATURE_REQUIRED` | external pack is unsigned | obtain a trusted signature or import only as owner-controlled private material when appropriate |
| `PACK_CONTENT_MISMATCH` | manifest/file/hash mismatch | quarantine and rebuild from the original source |
| `GOOGLE_ACCOUNT_MISMATCH` | connector principal is wrong | stop; authenticate the intended account in the isolated home |
| `DRIVE_ROOT_MISMATCH` | configured root differs from readback | stop; correct the binding, never fall back to My Drive |
| Keychain prompt | launcher/keyring drift | stop; confirm isolated GOG_HOME and encrypted file backend |
| PDF backend unavailable | LibreOffice or Poppler missing | install the declared system tools; do not substitute an unverified converter |
| external link prompt | Browser is stopping before egress | inspect destination and close unless the exact task authorizes navigation |
| approval stale | content or destination changed | request a new exact approval |
| receipt/readback failure | effect cannot be proven | treat as not completed; investigate before retry |

For suspected exposure or corruption, use [INCIDENT-RESPONSE.md](../security/INCIDENT-RESPONSE.md). Never solve a verification failure by deleting ledgers, copying credentials, disabling scans or using a different client's files.
