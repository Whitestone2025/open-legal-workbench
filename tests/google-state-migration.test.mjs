import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync, existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { 
  detectLegacyGoogleState,
  migrateGoogleStateFromRC7,
  revertGoogleStateMigration,
  verifyGoogleStateMigration
} from '../runtime/security/google-state-migration.mjs';

test('google-state-migration: detect legacy state', () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'migration-test-'));
  const profileRoot = join(tempDir, 'profile');
  const connectorsDir = join(profileRoot, 'state', 'connectors');
  mkdirSync(connectorsDir, { recursive: true });
  
  // Crear archivo legado
  writeFileSync(
    join(connectorsDir, 'google-workspace.json'),
    JSON.stringify({ account: 'test@example.com' })
  );
  
  const detection = detectLegacyGoogleState(profileRoot);
  assert.equal(detection.needsMigration, true);
  assert.ok(detection.legacyPaths.googleWorkspace);
});

test('google-state-migration: no legacy state detected', () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'migration-test-'));
  const profileRoot = join(tempDir, 'profile');
  mkdirSync(profileRoot, { recursive: true });
  
  const detection = detectLegacyGoogleState(profileRoot);
  assert.equal(detection.needsMigration, false);
});

test('google-state-migration: migrate successfully', () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'migration-test-'));
  const profileRoot = join(tempDir, 'profile');
  const connectorsDir = join(profileRoot, 'state', 'connectors');
  mkdirSync(connectorsDir, { recursive: true });
  
  // Crear archivo legado
  const legacyData = { account: 'test@example.com', driveRootId: 'root123' };
  writeFileSync(
    join(connectorsDir, 'google-workspace.json'),
    JSON.stringify(legacyData)
  );
  
  // Migrar
  const result = migrateGoogleStateFromRC7(profileRoot);
  assert.equal(result.migrated, true);
  assert.deepEqual(result.migratedFiles, ['google-workspace']);
  assert.ok(result.backupDir);
  assert.equal(result.errors.length, 0);
  
  // Verificar que el backup existe
  assert.ok(existsSync(join(result.backupDir, 'google-workspace.json')));
  assert.ok(existsSync(join(result.backupDir, 'google-workspace.json.migrated')));
});

test('google-state-migration: dry run does not modify files', () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'migration-test-'));
  const profileRoot = join(tempDir, 'profile');
  const connectorsDir = join(profileRoot, 'state', 'connectors');
  mkdirSync(connectorsDir, { recursive: true });
  
  const legacyPath = join(connectorsDir, 'google-workspace.json');
  writeFileSync(legacyPath, JSON.stringify({ account: 'test@example.com' }));
  
  // Dry run
  const result = migrateGoogleStateFromRC7(profileRoot, { dryRun: true });
  assert.equal(result.dryRun, true);
  assert.equal(result.migratedFiles.length, 1);
  
  // El archivo original debe seguir existiendo
  assert.ok(existsSync(legacyPath));
});

test('google-state-migration: revert migration', () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'migration-test-'));
  const profileRoot = join(tempDir, 'profile');
  const connectorsDir = join(profileRoot, 'state', 'connectors');
  mkdirSync(connectorsDir, { recursive: true });
  
  // Crear y migrar
  writeFileSync(
    join(connectorsDir, 'google-workspace.json'),
    JSON.stringify({ account: 'test@example.com' })
  );
  
  migrateGoogleStateFromRC7(profileRoot);
  
  // Verificar que el archivo original fue movido
  assert.ok(!existsSync(join(connectorsDir, 'google-workspace.json')));
  
  // Revertir
  const revertResult = revertGoogleStateMigration(profileRoot);
  assert.equal(revertResult.reverted, true);
  assert.deepEqual(revertResult.revertedFiles, ['google-workspace']);
  
  // Verificar que el archivo fue restaurado
  assert.ok(existsSync(join(connectorsDir, 'google-workspace.json')));
});

test('google-state-migration: verify migration', () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'migration-test-'));
  const profileRoot = join(tempDir, 'profile');
  const connectorsDir = join(profileRoot, 'state', 'connectors');
  mkdirSync(connectorsDir, { recursive: true });
  
  // Crear y migrar
  writeFileSync(
    join(connectorsDir, 'google-workspace.json'),
    JSON.stringify({ account: 'test@example.com' })
  );
  
  migrateGoogleStateFromRC7(profileRoot);
  
  // Verificar migración
  const verification = verifyGoogleStateMigration(profileRoot);
  assert.equal(verification.verified, true);
  assert.equal(verification.issues.length, 0);
});
