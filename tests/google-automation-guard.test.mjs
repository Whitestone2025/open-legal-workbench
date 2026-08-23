import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { 
  requireAttestationForGoogleAutomation,
  verifyNativeModeIsPrepareOnly,
  checkGoogleAutomationPermission
} from '../runtime/security/google-automation-guard.mjs';

test('google-automation-guard: blocks without attestation', () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'automation-guard-test-'));
  const profileRoot = join(tempDir, 'profile');
  mkdirSync(profileRoot, { recursive: true });
  
  assert.throws(() => {
    requireAttestationForGoogleAutomation(profileRoot);
  }, /GOOGLE_HARDENING_REQUIRED/);
});

test('google-automation-guard: allows with valid attestation', () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'automation-guard-test-'));
  const profileRoot = join(tempDir, 'profile');
  const stateDir = join(profileRoot, 'state');
  mkdirSync(stateDir, { recursive: true });
  
  const attestation = {
    version: '1.0',
    sandboxId: 'test-sandbox-123',
    capabilities: ['google-drive', 'google-sheets'],
    expiresAt: new Date(Date.now() + 3600000).toISOString(),
    signature: 'test-signature'
  };
  
  writeFileSync(join(stateDir, 'nemoclaw-attestation.json'), JSON.stringify(attestation));
  
  const result = requireAttestationForGoogleAutomation(profileRoot);
  assert.equal(result.allowed, true);
  assert.ok(result.capabilities.includes('google-drive'));
});

test('google-automation-guard: blocks missing capability', () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'automation-guard-test-'));
  const profileRoot = join(tempDir, 'profile');
  const stateDir = join(profileRoot, 'state');
  mkdirSync(stateDir, { recursive: true });
  
  const attestation = {
    version: '1.0',
    sandboxId: 'test-sandbox-123',
    capabilities: ['google-drive'],
    expiresAt: new Date(Date.now() + 3600000).toISOString(),
    signature: 'test-signature'
  };
  
  writeFileSync(join(stateDir, 'nemoclaw-attestation.json'), JSON.stringify(attestation));
  
  assert.throws(() => {
    checkGoogleAutomationPermission(profileRoot, 'google-sheets');
  }, /Missing capability 'google-sheets'/);
});

test('google-automation-guard: allows with required capability', () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'automation-guard-test-'));
  const profileRoot = join(tempDir, 'profile');
  const stateDir = join(profileRoot, 'state');
  mkdirSync(stateDir, { recursive: true });
  
  const attestation = {
    version: '1.0',
    sandboxId: 'test-sandbox-123',
    capabilities: ['google-drive', 'google-sheets'],
    expiresAt: new Date(Date.now() + 3600000).toISOString(),
    signature: 'test-signature'
  };
  
  writeFileSync(join(stateDir, 'nemoclaw-attestation.json'), JSON.stringify(attestation));
  
  const result = checkGoogleAutomationPermission(profileRoot, 'google-sheets');
  assert.equal(result.permitted, true);
  assert.equal(result.capability, 'google-sheets');
});

test('google-automation-guard: native mode is prepare-only', () => {
  const result = verifyNativeModeIsPrepareOnly();
  assert.equal(result.mode, 'prepare-only');
  assert.equal(result.enforced, true);
});
