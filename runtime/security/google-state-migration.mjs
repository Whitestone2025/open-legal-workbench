import { existsSync, readFileSync, writeFileSync, mkdirSync, renameSync, copyFileSync } from 'fs';
import { join } from 'path';
import { getHostStateDir, saveHostState, loadHostState } from './host-state.mjs';

/**
 * Migra el estado Google de RC.7 (dentro del perfil) al host-state (fuera del perfil).
 * La migración es reversible: crea un backup y puede revertirse si algo falla.
 */

export function getLegacyGoogleStatePath(profileRoot) {
  return join(profileRoot, 'state', 'connectors', 'google-workspace.json');
}

export function getLegacyOAuthPath(profileRoot) {
  return join(profileRoot, 'state', 'connectors', 'google-oauth.json');
}

export function getMigrationBackupDir(profileRoot) {
  return join(profileRoot, 'state', 'connectors', 'rc7-backup');
}

/**
 * Verifica si existe estado legado de RC.7 que necesita migración.
 * 
 * @param {string} profileRoot - Ruta al perfil
 * @returns {Object} { needsMigration, legacyPaths }
 */
export function detectLegacyGoogleState(profileRoot) {
  const legacyPaths = {
    googleWorkspace: getLegacyGoogleStatePath(profileRoot),
    oauth: getLegacyOAuthPath(profileRoot)
  };
  
  const needsMigration = existsSync(legacyPaths.googleWorkspace) || 
                         existsSync(legacyPaths.oauth);
  
  return {
    needsMigration,
    legacyPaths
  };
}

/**
 * Migra el estado Google de RC.7 al host-state.
 * 
 * @param {string} profileRoot - Ruta al perfil
 * @param {Object} options - { force, dryRun }
 * @returns {Object} { migrated, backedUp, errors }
 */
export function migrateGoogleStateFromRC7(profileRoot, options = {}) {
  const { force = false, dryRun = false } = options;
  
  const detection = detectLegacyGoogleState(profileRoot);
  if (!detection.needsMigration) {
    return {
      migrated: false,
      reason: 'No legacy state found'
    };
  }
  
  const backupDir = getMigrationBackupDir(profileRoot);
  const migrated = [];
  const errors = [];
  
  // Crear directorio de backup
  if (!dryRun && !existsSync(backupDir)) {
    mkdirSync(backupDir, { recursive: true, mode: 0o700 });
  }
  
  // Migrar google-workspace.json
  if (existsSync(detection.legacyPaths.googleWorkspace)) {
    try {
      const legacyData = JSON.parse(readFileSync(detection.legacyPaths.googleWorkspace, 'utf-8'));
      
      if (!dryRun) {
        // Guardar en host-state
        saveHostState('google-workspace', legacyData);
        
        // Crear backup
        const backupPath = join(backupDir, 'google-workspace.json');
        copyFileSync(detection.legacyPaths.googleWorkspace, backupPath);
        
        // Renombrar archivo original (no borrar, para reversibilidad)
        renameSync(
          detection.legacyPaths.googleWorkspace,
          join(backupDir, 'google-workspace.json.migrated')
        );
      }
      
      migrated.push('google-workspace');
      
    } catch (error) {
      errors.push({
        file: 'google-workspace.json',
        error: error.message
      });
    }
  }
  
  // Migrar google-oauth.json
  if (existsSync(detection.legacyPaths.oauth)) {
    try {
      const legacyData = JSON.parse(readFileSync(detection.legacyPaths.oauth, 'utf-8'));
      
      if (!dryRun) {
        // Guardar en host-state
        saveHostState('google-oauth', legacyData);
        
        // Crear backup
        const backupPath = join(backupDir, 'google-oauth.json');
        copyFileSync(detection.legacyPaths.oauth, backupPath);
        
        // Renombrar archivo original
        renameSync(
          detection.legacyPaths.oauth,
          join(backupDir, 'google-oauth.json.migrated')
        );
      }
      
      migrated.push('google-oauth');
      
    } catch (error) {
      errors.push({
        file: 'google-oauth.json',
        error: error.message
      });
    }
  }
  
  return {
    migrated: migrated.length > 0,
    migratedFiles: migrated,
    backupDir: dryRun ? null : backupDir,
    errors,
    dryRun
  };
}

/**
 * Revierte la migración de RC.7, restaurando el estado al perfil.
 * 
 * @param {string} profileRoot - Ruta al perfil
 * @returns {Object} { reverted, errors }
 */
export function revertGoogleStateMigration(profileRoot) {
  const backupDir = getMigrationBackupDir(profileRoot);
  
  if (!existsSync(backupDir)) {
    return {
      reverted: false,
      reason: 'No backup found'
    };
  }
  
  const reverted = [];
  const errors = [];
  
  // Revertir google-workspace
  const workspaceBackup = join(backupDir, 'google-workspace.json.migrated');
  if (existsSync(workspaceBackup)) {
    try {
      const targetPath = getLegacyGoogleStatePath(profileRoot);
      renameSync(workspaceBackup, targetPath);
      reverted.push('google-workspace');
    } catch (error) {
      errors.push({
        file: 'google-workspace.json',
        error: error.message
      });
    }
  }
  
  // Revertir google-oauth
  const oauthBackup = join(backupDir, 'google-oauth.json.migrated');
  if (existsSync(oauthBackup)) {
    try {
      const targetPath = getLegacyOAuthPath(profileRoot);
      renameSync(oauthBackup, targetPath);
      reverted.push('google-oauth');
    } catch (error) {
      errors.push({
        file: 'google-oauth.json',
        error: error.message
      });
    }
  }
  
  return {
    reverted: reverted.length > 0,
    revertedFiles: reverted,
    errors
  };
}

/**
 * Verifica que la migración se completó correctamente.
 * 
 * @param {string} profileRoot - Ruta al perfil
 * @returns {Object} { verified, issues }
 */
export function verifyGoogleStateMigration(profileRoot) {
  const issues = [];
  
  // Verificar que el estado legado ya no existe (o está marcado como migrado)
  const legacyWorkspace = getLegacyGoogleStatePath(profileRoot);
  const legacyOAuth = getLegacyOAuthPath(profileRoot);
  
  if (existsSync(legacyWorkspace)) {
    issues.push('Legacy google-workspace.json still exists');
  }
  
  if (existsSync(legacyOAuth)) {
    issues.push('Legacy google-oauth.json still exists');
  }
  
  // Verificar que el estado nuevo existe en host-state
  const hostWorkspace = loadHostState('google-workspace');
  const hostOAuth = loadHostState('google-oauth');
  
  if (!hostWorkspace && !hostOAuth) {
    issues.push('No state found in host-state');
  }
  
  return {
    verified: issues.length === 0,
    issues
  };
}
