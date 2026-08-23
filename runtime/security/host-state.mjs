import { createHash, randomUUID } from 'crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, chmodSync } from 'fs';
import { join } from 'path';

/**
 * Host-state: almacenamiento de estado Google fuera del perfil Hermes.
 * Vive en ~/.config/olw-host/ (o equivalente por SO), nunca dentro del repo o workspace.
 */

export function getHostStateDir() {
  const home = process.env.HOME || process.env.USERPROFILE || '/tmp';
  return join(home, '.config', 'olw-host');
}

export function ensureHostStateDir() {
  const dir = getHostStateDir();
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
  return dir;
}

export function saveHostState(key, data) {
  const dir = ensureHostStateDir();
  const path = join(dir, `${key}.json`);
  writeFileSync(path, JSON.stringify(data, null, 2), { mode: 0o600 });
  return path;
}

export function loadHostState(key) {
  const dir = getHostStateDir();
  const path = join(dir, `${key}.json`);
  if (!existsSync(path)) return null;
  return JSON.parse(readFileSync(path, 'utf-8'));
}

export function hashAction(action) {
  return createHash('sha256').update(JSON.stringify(action)).digest('hex');
}

/**
 * Crea un grant Ed25519 para ejecutar una acción Google.
 * El grant está ligado a: hash de acción, cuenta, expiración.
 */
export function createGrant(action, account, expiresAt) {
  const grantId = randomUUID();
  const actionHash = hashAction(action);
  
  const grant = {
    grantId,
    actionHash,
    account,
    expiresAt: expiresAt.toISOString(),
    createdAt: new Date().toISOString(),
    used: false,
    receiptId: null
  };
  
  saveHostState(`grant-${grantId}`, grant);
  return grant;
}

export function validateGrant(grantId, action, account) {
  const grant = loadHostState(`grant-${grantId}`);
  if (!grant) return { valid: false, reason: 'Grant not found' };
  
  const actionHash = hashAction(action);
  if (grant.actionHash !== actionHash) {
    return { valid: false, reason: 'Action hash mismatch' };
  }
  
  if (grant.account !== account) {
    return { valid: false, reason: 'Account mismatch' };
  }
  
  if (new Date(grant.expiresAt) < new Date()) {
    return { valid: false, reason: 'Grant expired' };
  }
  
  if (grant.used) {
    return { valid: false, reason: 'Grant already used' };
  }
  
  return { valid: true, grant };
}

export function markGrantUsed(grantId, receiptId) {
  const grant = loadHostState(`grant-${grantId}`);
  if (!grant) throw new Error(`Grant ${grantId} not found`);
  
  grant.used = true;
  grant.receiptId = receiptId;
  grant.usedAt = new Date().toISOString();
  
  saveHostState(`grant-${grantId}`, grant);
  return grant;
}
