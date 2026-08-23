import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync, existsSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { 
  saveProviderAuth,
  loadProviderAuth,
  listAuthenticatedProviders,
  removeProviderAuth,
  verifyProviderAuth,
  verifySharedAuthBlocked
} from '../runtime/security/provider-auth.mjs';

test('provider-auth: save and load credentials', () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'provider-auth-test-'));
  const profileRoot = join(tempDir, 'profile');
  mkdirSync(profileRoot, { recursive: true });
  
  const credentials = { token: 'abc123', expiresAt: '2026-12-31' };
  const result = saveProviderAuth(profileRoot, 'google', credentials);
  
  assert.equal(result.saved, true);
  assert.ok(existsSync(result.path));
  
  const loaded = loadProviderAuth(profileRoot, 'google');
  assert.deepEqual(loaded, credentials);
});

test('provider-auth: load non-existent provider returns null', () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'provider-auth-test-'));
  const profileRoot = join(tempDir, 'profile');
  mkdirSync(profileRoot, { recursive: true });
  
  const loaded = loadProviderAuth(profileRoot, 'nonexistent');
  assert.equal(loaded, null);
});

test('provider-auth: list authenticated providers', () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'provider-auth-test-'));
  const profileRoot = join(tempDir, 'profile');
  mkdirSync(profileRoot, { recursive: true });
  
  saveProviderAuth(profileRoot, 'google', { token: 'google-token' });
  saveProviderAuth(profileRoot, 'microsoft', { token: 'ms-token' });
  
  const providers = listAuthenticatedProviders(profileRoot);
  assert.equal(providers.length, 2);
  assert.ok(providers.includes('google'));
  assert.ok(providers.includes('microsoft'));
});

test('provider-auth: remove provider credentials', () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'provider-auth-test-'));
  const profileRoot = join(tempDir, 'profile');
  mkdirSync(profileRoot, { recursive: true });
  
  saveProviderAuth(profileRoot, 'google', { token: 'abc123' });
  
  const result = removeProviderAuth(profileRoot, 'google');
  assert.equal(result.removed, true);
  
  const loaded = loadProviderAuth(profileRoot, 'google');
  assert.equal(loaded, null);
});

test('provider-auth: verify provider authentication', () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'provider-auth-test-'));
  const profileRoot = join(tempDir, 'profile');
  mkdirSync(profileRoot, { recursive: true });
  
  const credentials = { token: 'abc123' };
  saveProviderAuth(profileRoot, 'google', credentials);
  
  const verification = verifyProviderAuth(profileRoot, 'google');
  assert.equal(verification.authenticated, true);
  assert.deepEqual(verification.credentials, credentials);
});

test('provider-auth: verify non-authenticated provider', () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'provider-auth-test-'));
  const profileRoot = join(tempDir, 'profile');
  mkdirSync(profileRoot, { recursive: true });
  
  const verification = verifyProviderAuth(profileRoot, 'google');
  assert.equal(verification.authenticated, false);
  assert.ok(verification.reason.includes('No credentials found'));
});

test('provider-auth: block shared auth global', () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'provider-auth-test-'));
  const profileRoot = join(tempDir, 'profile');
  const stateDir = join(profileRoot, 'state');
  mkdirSync(stateDir, { recursive: true });
  
  // Sin shared auth
  const check1 = verifySharedAuthBlocked(profileRoot);
  assert.equal(check1.blocked, true);
  
  // Crear shared auth (violación)
  writeFileSync(join(stateDir, 'shared-auth.json'), '{}');
  
  const check2 = verifySharedAuthBlocked(profileRoot);
  assert.equal(check2.blocked, false);
  assert.ok(check2.reason.includes('Shared auth global detected'));
});

test('provider-auth: save fails if shared auth exists', () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'provider-auth-test-'));
  const profileRoot = join(tempDir, 'profile');
  const stateDir = join(profileRoot, 'state');
  mkdirSync(stateDir, { recursive: true });
  
  // Crear shared auth (violación)
  writeFileSync(join(stateDir, 'shared-auth.json'), '{}');
  
  assert.throws(() => {
    saveProviderAuth(profileRoot, 'google', { token: 'abc123' });
  }, /Shared auth global detected/);
});
