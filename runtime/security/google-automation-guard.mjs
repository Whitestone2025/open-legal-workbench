import { verifyNemoClawAttestation } from './nemoclaw-attestation.mjs';
import { join } from 'path';

/**
 * Guarda que protege la automatización Google.
 * Requiere atestación NemoClaw válida antes de permitir operaciones automáticas.
 */

export function requireAttestationForGoogleAutomation(profileRoot) {
  const attestationPath = join(profileRoot, 'state', 'nemoclaw-attestation.json');
  const result = verifyNemoClawAttestation(attestationPath);
  
  if (!result.valid) {
    throw new Error(
      `GOOGLE_HARDENING_REQUIRED: ${result.reason}\n` +
      'Google automation requires valid NemoClaw/OpenShell attestation.\n' +
      'Native mode is prepare-only. Automatic execution is blocked.'
    );
  }
  
  return {
    allowed: true,
    attestation: result.attestation,
    capabilities: result.attestation.capabilities
  };
}

export function verifyNativeModeIsPrepareOnly() {
  return {
    mode: 'prepare-only',
    enforced: true,
    message: 'Native Hermes mode is prepare-only. No automatic Google execution.'
  };
}

export function checkGoogleAutomationPermission(profileRoot, requiredCapability) {
  const guard = requireAttestationForGoogleAutomation(profileRoot);
  
  if (!guard.capabilities.includes(requiredCapability)) {
    throw new Error(
      `GOOGLE_HARDENING_REQUIRED: Missing capability '${requiredCapability}'\n` +
      `Available capabilities: ${guard.capabilities.join(', ')}`
    );
  }
  
  return {
    permitted: true,
    capability: requiredCapability,
    attestation: guard.attestation
  };
}
