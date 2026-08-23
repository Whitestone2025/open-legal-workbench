import { createHash, randomUUID } from 'crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import { validateGrant, markGrantUsed, saveHostState, loadHostState } from './host-state.mjs';

/**
 * Host executor: ejecuta acciones Google con grants válidos.
 * Genera receipts idempotentes y mantiene ledger de ejecuciones.
 */

export function getReceiptsDir() {
  const home = process.env.HOME || process.env.USERPROFILE || '/tmp';
  const dir = join(home, '.config', 'olw-host', 'receipts');
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
  return dir;
}

export function hashReceipt(receipt) {
  return createHash('sha256').update(JSON.stringify(receipt)).digest('hex');
}

/**
 * Ejecuta una acción Google con un grant válido.
 * 
 * @param {Object} action - Acción a ejecutar (ej: { type: 'drive.createFolder', params: {...} })
 * @param {string} account - Cuenta Google que ejecuta
 * @param {string} grantId - ID del grant autorizado
 * @param {Function} executor - Función que ejecuta la acción real
 * @returns {Object} Receipt de ejecución
 */
export async function executeWithGrant(action, account, grantId, executor) {
  // Validar grant
  const validation = validateGrant(grantId, action, account);
  if (!validation.valid) {
    throw new Error(`Invalid grant: ${validation.reason}`);
  }
  
  // Verificar idempotencia: ¿ya se ejecutó esta acción?
  const actionHash = createHash('sha256').update(JSON.stringify(action)).digest('hex');
  const existingReceipt = findReceiptByActionHash(actionHash);
  if (existingReceipt) {
    return {
      replayed: true,
      receiptId: existingReceipt.receiptId,
      ...existingReceipt
    };
  }
  
  // Ejecutar acción
  const result = await executor(action, account);
  
  // Crear receipt
  const receiptId = randomUUID();
  const receipt = {
    receiptId,
    grantId,
    actionHash,
    action,
    account,
    result,
    executedAt: new Date().toISOString(),
    success: true
  };
  
  // Guardar receipt
  saveReceipt(receipt);
  
  // Marcar grant como usado
  markGrantUsed(grantId, receiptId);
  
  return {
    replayed: false,
    ...receipt
  };
}

export function saveReceipt(receipt) {
  const dir = getReceiptsDir();
  const path = join(dir, `${receipt.receiptId}.json`);
  writeFileSync(path, JSON.stringify(receipt, null, 2), { mode: 0o600 });
  return path;
}

export function loadReceipt(receiptId) {
  const dir = getReceiptsDir();
  const path = join(dir, `${receiptId}.json`);
  if (!existsSync(path)) return null;
  return JSON.parse(readFileSync(path, 'utf-8'));
}

export function findReceiptByActionHash(actionHash) {
  const dir = getReceiptsDir();
  const { readdirSync } = require('fs');
  
  try {
    const files = readdirSync(dir);
    for (const file of files) {
      if (!file.endsWith('.json')) continue;
      const receipt = JSON.parse(readFileSync(join(dir, file), 'utf-8'));
      if (receipt.actionHash === actionHash) {
        return receipt;
      }
    }
  } catch (err) {
    // Directorio no existe o está vacío
  }
  
  return null;
}

/**
 * Crea un plan de acción Google (prepare-only mode).
 * No ejecuta nada, solo describe qué se haría.
 */
export function prepareAction(action, account) {
  const actionHash = createHash('sha256').update(JSON.stringify(action)).digest('hex');
  
  return {
    planId: randomUUID(),
    actionHash,
    action,
    account,
    createdAt: new Date().toISOString(),
    status: 'prepared',
    requiresAuthorization: true
  };
}

/**
 * Verifica que el modo nativo Hermes está en prepare-only.
 */
export function verifyPrepareOnlyMode() {
  const mode = process.env.OLW_GOOGLE_MODE || 'prepare-only';
  if (mode !== 'prepare-only') {
    throw new Error(`Google mode must be 'prepare-only', got '${mode}'`);
  }
  return { mode, verified: true };
}
