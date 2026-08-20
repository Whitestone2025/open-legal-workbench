# Threat model

Open Legal Workbench assumes that source documents, imported packs, model output, websites and connector responses may be hostile. It also assumes an honest operator can select the wrong client, account, root, version or recipient.

| Threat | Boundary | Required mitigation | Verification |
|---|---|---|---|
| Cross-client disclosure | scope/storage | exact firm/client/matter/run IDs; no fallback | negative scope tests |
| Prompt injection in evidence | intake/research | raw inputs isolated; claims require provenance | capability tests |
| Malicious or substituted pack | pack trust | immutable quarantine, hashes, rights, Ed25519 signer policy | pack and signature tests |
| Credential or browser-state publication | repository/profile | user-owned state, scanner, isolated homes | publication and profile-isolation gates |
| Wrong Google account/root | connector | explicit binding and live readback | connector tests |
| Unauthorized external action | executor | exact approval, separation, idempotency, readback | control-plane tests |
| Dependency substitution | supply chain | pinned external release/checksum, deterministic SBOM | security verifier |
| Sensitive telemetry | runtime | telemetry disabled; no payload/identifier exporters | source/config verifier |
| Destructive incident response | operations | quarantine and revoke; preserve evidence | incident runbook |
| Agent sandbox escape or overbroad host access | optional NemoClaw/OpenShell boundary | exact workspace mount, no HOME/global profiles/keyrings/Docker socket, platform controls and fail-closed attestation | NemoClaw security tests and `security-doctor` |

Residual risks include model error, incomplete legal sources, unsafe user-authored templates, compromised host devices and professional misuse. None can be represented as eliminated by automated tests.

The optional reinforced runtime is specified in [NemoClaw hardening](NEMOCLAW-HARDENING.md). NemoClaw is alpha and therefore reduces selected attack surfaces only when every required control is attested; it is not a safety guarantee.
