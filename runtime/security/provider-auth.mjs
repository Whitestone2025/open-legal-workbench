import { existsSync, readFileSync, writeFileSync, mkdirSync, readdirSync, unlinkSync } from 'fs';
import { join } from 'path';
import { getHostStateDir, saveHostState, loadHostState } from './host-state.mjs';

/**
 * Sistema de autenticación de proveedores aislado.
 * Cada proveedor (Google, Microsoft, etc.) tiene su propio auth aislado.
 * Bloquea el uso de shared auth global para mantener el aislamiento.
 */

export function getProviderAuthDir(profileRoot) {
  return join(profileRoot, 'state', 'providers');
}

export function getProviderAuthPath(profileRoot, provider) {
  return join(getProviderAuthDir(profileRoot), `${provider}-auth.json`);
}

export function getSharedAuthPath(profileRoot) {
  return join(profileRoot, 'state', 'shared-auth.json');
}

/**
 * Verifica que no existe shared auth global (debe estar bloqueado).
 * 
 * @param {string} profileRoot - Ruta al perfil
 * @returns {Object} { blocked, reason? }
 */
export function verifySharedAuthBlocked(profileRoot) {
  const sharedAuthPath = getSharedAuthPath(profileRoot);
  
  if (existsSync(sharedAuthPath)) {
    return {
      blocked: false,
      reason: 'Shared auth global detected - this violates isolation policy'
    };
  }
  
  return {
    blocked: true
  };
}

/**
 * Guarda credenciales de un proveedor específico.
 * 
 * @param {string} profileRoot - Ruta al perfil
 * @param {string} provider - Nombre del proveedor (ej: 'google', 'microsoft')
 * @param {Object} credentials - Credenciales a guardar
 * @returns {Object} { saved, path }
 */
export function saveProviderAuth(profileRoot, provider, credentials) {
  // Verificar que no hay shared auth
  const sharedCheck = verifySharedAuthBlocked(profileRoot);
  if (!sharedCheck.blocked) {
    throw new Error(sharedCheck.reason);
  }
  
  const providersDir = getProviderAuthDir(profileRoot);
  if (!existsSync(providersDir)) {
    mkdirSync(providersDir, { recursive: true, mode: 0o700 });
  }
  
  const authPath = getProviderAuthPath(profileRoot, provider);
  const authData = {
    provider,
    credentials,
    savedAt: new Date().toISOString(),
    version: '1.0'
  };
  
  writeFileSync(authPath, JSON.stringify(authData, null, 2), { mode: 0o600 });
  
  return {
    saved: true,
    path: authPath
  };
}

/**
 * Carga credenciales de un proveedor específico.
 * 
 * @param {string} profileRoot - Ruta al perfil
 * @param {string} provider - Nombre del proveedor
 * @returns {Object|null} Credenciales o null si no existen
 */
export function loadProviderAuth(profileRoot, provider) {
  const authPath = getProviderAuthPath(profileRoot, provider);
  
  if (!existsSync(authPath)) {
    return null;
  }
  
  const authData = JSON.parse(readFileSync(authPath, 'utf-8'));
  return authData.credentials;
}

/**
 * Lista todos los proveedores autenticados.
 * 
 * @param {string} profileRoot - Ruta al perfil
 * @returns {Array<string>} Lista de nombres de proveedores
 */
export function listAuthenticatedProviders(profileRoot) {
  const providersDir = getProviderAuthDir(profileRoot);
  
  if (!existsSync(providersDir)) {
    return [];
  }
  
  const files = readdirSync(providersDir);
  return files.filter(file => file.endsWith('-auth.json')).map(file => file.replace('-auth.json', ''));
}

/**
 * Elimina credenciales de un proveedor.
 * 
 * @param {string} profileRoot - Ruta al perfil
 * @param {string} provider - Nombre del proveedor
 * @returns {Object} { removed }
 */
export function removeProviderAuth(profileRoot, provider) {
  const authPath = getProviderAuthPath(profileRoot, provider);
  
  if (!existsSync(authPath)) {
    return { removed: false };
  }
  
  unlinkSync(authPath);
  return { removed: true };
}

/**
 * Verifica que un proveedor específico está autenticado.
 * 
 * @param {string} profileRoot - Ruta al perfil
 * @param {string} provider - Nombre del proveedor
 * @returns {Object} { authenticated, credentials? }
 */
export function verifyProviderAuth(profileRoot, provider) {
  const credentials = loadProviderAuth(profileRoot, provider);
  
  if (!credentials) {
    return {
      authenticated: false,
      reason: `No credentials found for provider: ${provider}`
    };
  }
  
  return {
    authenticated: true,
    credentials
  };
}
