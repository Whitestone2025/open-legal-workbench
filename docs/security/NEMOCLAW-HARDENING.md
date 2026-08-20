# Optional NemoClaw/OpenShell hardening

Open Legal Workbench can run Hermes in a reinforced NVIDIA NemoClaw/OpenShell sandbox. This is an optional external runtime, not bundled code and not a claim that legal or cybersecurity risk has been eliminated. The ordinary isolated Hermes profile remains available with lower assurance.

## Reviewed upstream

- Repository: [NVIDIA/NemoClaw](https://github.com/NVIDIA/NemoClaw)
- Documentation: [NVIDIA NemoClaw documentation](https://docs.nvidia.com/nemoclaw/latest/)
- License: Apache-2.0
- Reviewed signed commit: `ee7a17696033749cb1e6d201367b6ce69ba0e271`
- Upstream package version: `0.1.0`
- Maturity: alpha; no GitHub release artifact was available at review time.

For that reason, OLW never runs `curl | bash`, never installs a mutable branch automatically and never treats the mere presence of a `nemoclaw` binary as proof of protection. A maintainer may separately build or install the exact reviewed revision, but the security doctor stays fail-closed until the installation supplies a matching attestation.

## Authority boundaries

Hermes inside the sandbox may reason, draft, inspect the exact matter workspace and propose tool calls. It does not receive Google OAuth refresh tokens, the Google keyring, provider secrets, the host home, global Hermes profiles or the Docker socket.

The OpenShell gateway keeps model-provider credentials and injects them only at authorized egress. The host-side OLW control plane retains approvals, Google connector execution, receipts and readback. Google is therefore an executor boundary, not a credential copied into the NemoClaw sandbox.

## Required production controls

The executable contract is `contracts/security/nemoclaw-runtime.json`. Reinforced mode requires all common controls plus platform-specific proof:

- deny-by-default L7 network policy, exact destinations and loopback-only dashboard;
- manual approvals, restricted evaluation and unsafe Browser evaluation disabled;
- provider placeholders only inside the sandbox and gateway-side credential injection;
- exact matter workspace mount; no host home, global profile, Google keyring or Docker socket;
- capability drop, `no-new-privileges`, read-only root, temporary writable runtime and resource limits;
- Linux: Landlock, seccomp and network namespace enforcement;
- macOS: an attested OpenShell sandbox and VM boundary.

NemoClaw documents some controls as best-effort. OLW does not accept silent degradation for reinforced production mode. If a required control cannot be observed, `security-doctor` reports `degraded` or `not-installed`; the operator may use native isolated mode only after acknowledging its lower assurance.

## Doctor

```bash
node scripts/olw.mjs security-doctor --root /absolute/isolated/root --mode nemoclaw
```

If both external binaries are present, pass an absolute locally generated attestation:

```bash
node scripts/olw.mjs security-doctor --root /absolute/isolated/root --mode nemoclaw --attestation-file /absolute/private/attestation.json
```

The attestation is private operational state and must never enter Git. The doctor validates the exact source commit, all mandatory controls, prohibited mounts and absence of raw credential material. It does not install or authorize anything.

## Residual risk

NemoClaw is alpha software. Host compromise, hypervisor/container escape, unsafe policies, malicious documents, model mistakes and professional misuse remain possible. Lawyers must keep devices patched, use encrypted storage, review approvals and treat sandbox output as untrusted until professionally reviewed.
