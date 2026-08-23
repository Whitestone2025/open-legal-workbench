import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync, existsSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { verifyNemoClawAttestation } from '../runtime/security/nemoclaw-attestation.mjs';

test('nemoclaw-attestation: verify valid attestation', () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'nemoclaw-test-'));
  const attestationPath = join(tempDir, 'attestation.json');
  
  const attestation = {
    version: '1.0',
    sandboxId: 'test-sandbox-123',
    capabilities: ['google-drive', 'google-sheets'],
    expiresAt: new Date(Date.now() + 3600000).toISOString(),
    signature: 'test-signature'
  };
  
  writeFileSync(attestationPath, JSON.stringify(attestation));
  
  const result = verifyNemoClawAttestation(attestationPath);
  assert.equal(result.valid, true);
  assert.equal(result.attestation.sandboxId, 'test-sandbox-123');
  
  rmSync(tempDir, { recursive: true });
});

test('nemoclaw-attestation: missing attestation file fails', () => {
  const result = verifyNemoClawAttestation('/nonexistent/path/attestation.json');
  assert.equal(result.valid, false);
  assert.equal(result.reason, 'Attestation file not found');
});

test('nemoclaw-attestation: expired attestation fails', () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'nemoclaw-test-'));
  const attestationPath = join(tempDir, 'attestation.json');
  
  const attestation = {
    version: '1.0',
    sandboxId: 'test-sandbox-123',
    capabilities: ['google-drive'],
    expiresAt: new Date(Date.now() - 1000).toISOString(), // Already expired
    signature: 'test-signature'
  };
  
  writeFileSync(attestationPath, JSON.stringify(attestation));
  
  const result = verifyNemoClawAttestation(attestationPath);
  assert.equal(result.valid, false);
  assert.equal(result.reason, 'Attestation expired');
  
  rmSync(tempDir, { recursive: true });
});

test('nemoclaw-attestation: missing required fields fails', () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'nemoclaw-test-'));
  const attestationPath = join(tempDir, 'attestation.json');
  
  const attestation = {
    version: '1.0',
    sandboxId: 'test-sandbox-123'
    // Missing capabilities, expiresAt, signature
  };
  
  writeFileSync(attestationPath, JSON.stringify(attestation));
  
  const result = verifyNemoClawAttestation(attestationPath);
  assert.equal(result.valid, false);
  assert.equal(result.reason, 'Missing required fields');
  
  rmSync(tempDir, { recursive: true });
});

test('nemoclaw-attestation: invalid capability fails', () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'nemoclaw-test-'));
  const attestationPath = join(tempDir, 'attestation.json');
  
  const attestation = {
    version: '1.0',
    sandboxId: 'test-sandbox-123',
    capabilities: ['invalid-capability'],
    expiresAt: new Date(Date.now() + 3600000).toISOString(),
    signature: 'test-signature'
  };
  
  writeFileSync(attestationPath, JSON.stringify(attestation));
  
  const result = verifyNemoClawAttestation(attestationPath);
  assert.equal(result.valid, false);
  assert.equal(result.reason, 'Invalid capability: invalid-capability');
  
  rmSync(tempDir, { recursive: true });
});
