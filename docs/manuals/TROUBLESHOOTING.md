# Troubleshooting

| Symptom | Meaning | Safe action |
|---|---|---|
| `PROFILE_NOT_INSTALLED` | wrong root or incomplete install | run profile doctor; do not point at another profile |
| model slot missing/`auto` | routing is ambiguous | configure all six provider/model pairs |
| `No Codex credentials stored` | the clean profile has no provider grant | run `hermes --profile open-legal-workbench auth add openai-codex --type oauth` with the isolated `HERMES_HOME`; complete the device flow as the lawyer |
| model works only when launched from a shell | an ambient API key leaked into provider selection | stop; relaunch through the OLW launcher and authenticate inside the named profile |
| `CONFLICT_NOT_CLEARED` | client gate is incomplete | obtain an exact qualified-human decision |
| `ENGAGEMENT_NOT_ACCEPTED` | scope has no accepted engagement | record acceptance and exclusions |
| `OPERATION_INPUT_CONFLICT` | same Run received material drift | open a new Run or versioned continuation |
| `cannot_assess` | authority cannot be proven | obtain jurisdiction/source/date; do not invent an answer |
| `PACK_SIGNATURE_REQUIRED` | external pack is unsigned | obtain a trusted signature or import only as owner-controlled private material when appropriate |
| `PACK_CONTENT_MISMATCH` | manifest/file/hash mismatch | quarantine and rebuild from the original source |
| `GOOGLE_ACCOUNT_MISMATCH` | connector principal is wrong | stop; authenticate the intended account in the isolated home |
| `DRIVE_ROOT_MISMATCH` | configured root differs from readback | stop; correct the binding, never fall back to My Drive |
| Keychain prompt | a global `gog` or wrong launcher was used | stop; use `olw-google-auth.mjs`; OLW's file backend does not use Keychain |
| `UNSAFE_KEYRING_SECRET_PERMISSIONS` | private keyring secret is group/world accessible | restore owner-only `0600`; do not regenerate over an unexplained file |
| PDF backend unavailable | LibreOffice or Poppler missing | install the declared system tools; do not substitute an unverified converter |
| external link prompt | Browser is stopping before egress | inspect destination and close unless the exact task authorizes navigation |
| agent proposes `browser_exec`, Chrome or Computer Use | wrong Browser surface | stop; use only native `open_preview` + `read_preview` in Desktop |
| approval stale | content or destination changed | request a new exact approval |
| receipt/readback failure | effect cannot be proven | treat as not completed; investigate before retry |

For suspected exposure or corruption, use [INCIDENT-RESPONSE.md](../security/INCIDENT-RESPONSE.md). Never solve a verification failure by deleting ledgers, copying credentials, disabling scans or using a different client's files.
