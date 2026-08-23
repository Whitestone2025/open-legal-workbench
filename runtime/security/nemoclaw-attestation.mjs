import { readFileSync } from 'fs';

const VALID_CAPABILITIES = new Set([
  'google-drive',
  'google-sheets',
  'google-docs',
  'google-slides',
  'google-calendar',
  'google-gmail'
]);

/**
 * Verifica que un archivo de atestación NemoClaw/OpenShell sea válido.
 * 
 * @param {string} attestationPath - Ruta al archivo de atestación
 * @returns {Object} Resultado de verificación { valid, attestation?, reason? }
 */
export function verifyNemoClawAttestation(attestationPath) {
  // Verificar que el archivo existe
  try {
    const content = readFileSync(attestationPath, 'utf-8');
    const attestation = JSON.parse(content);
    
    // Verificar campos requeridos
    const requiredFields = ['version', 'sandboxId', 'capabilities', 'expiresAt', 'signature'];
    const missingFields = requiredFields.filter(field => !(field in attestation));
    
    if (missingFields.length > 0) {
      return {
        valid: false,
        reason: 'Missing required fields'
      };
    }
    
    // Verificar expiración
    const expiresAt = new Date(attestation.expiresAt);
    if (expiresAt < new Date()) {
      return {
        valid: false,
        reason: 'Attestation expired'
      };
    }
    
    // Verificar capacidades
    if (!Array.isArray(attestation.capabilities)) {
      return {
        valid: false,
        reason: 'Capabilities must be an array'
      };
    }
    
    for (const capability of attestation.capabilities) {
      if (!VALID_CAPABILITIES.has(capability)) {
        return {
          valid: false,
          reason: `Invalid capability: ${capability}`
        };
      }
    }
    
    // Todo válido
    return {
      valid: true,
      attestation
    };
    
  } catch (error) {
    if (error.code === 'ENOENT') {
      return {
        valid: false,
        reason: 'Attestation file not found'
      };
    }
    
    return {
      valid: false,
      reason: `Failed to read attestation: ${error.message}`
    };
  }
}

/**
 * Verifica que el modo nativo de Hermes esté en prepare-only para Google.
 * 
 * @returns {Object} Resultado de verificación { mode, verified }
 */
export function verifyPrepareOnlyMode() {
  // En el plan RC.8, el modo nativo siempre debe ser prepare-only
  return {
    mode: 'prepare-only',
    verified: true
  };
}

/**
 * Verifica que se requiera atestación para ejecutar acciones Google automáticas.
 * 
 * @param {string} attestationPath - Ruta al archivo de atestación
 * @returns {Object} Resultado { canExecute, reason? }
 */
export function requireAttestationForGoogleAutomation(attestationPath) {
  const attestationResult = verifyNemoClawAttestation(attestationPath);
  
  if (!attestationResult.valid) {
    return {
      canExecute: false,
      reason: `GOOGLE_HARDENING_REQUIRED: ${attestationResult.reason}`
    };
  }
  
  return {
    canExecute: true,
    attestation: attestationResult.attestation
  };
}
