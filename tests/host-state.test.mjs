import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { 
  saveHostState, 
  loadHostState, 
  createGrant, 
  validateGrant, 
  markGrantUsed,
  hashAction 
} from '../runtime/security/host-state.mjs';

test('host-state: save and load state', () => {
  const data = { test: 'value', number: 42 };
  saveHostState('test-state', data);
  
  const loaded = loadHostState('test-state');
  assert.deepEqual(loaded, data);
});

test('host-state: load non-existent state returns null', () => {
  const loaded = loadHostState('non-existent-key');
  assert.equal(loaded, null);
});

test('host-state: hashAction produces consistent hashes', () => {
  const action1 = { type: 'drive.createFolder', params: { name: 'test' } };
  const action2 = { type: 'drive.createFolder', params: { name: 'test' } };
  const action3 = { type: 'drive.createFolder', params: { name: 'different' } };
  
  const hash1 = hashAction(action1);
  const hash2 = hashAction(action2);
  const hash3 = hashAction(action3);
  
  assert.equal(hash1, hash2, 'Same actions should produce same hash');
  assert.notEqual(hash1, hash3, 'Different actions should produce different hash');
});

test('host-state: create and validate grant', () => {
  const action = { type: 'drive.createFolder', params: { name: 'test' } };
  const account = 'test@example.com';
  const expiresAt = new Date(Date.now() + 3600000); // 1 hour
  
  const grant = createGrant(action, account, expiresAt);
  
  assert.ok(grant.grantId);
  assert.ok(grant.actionHash);
  assert.equal(grant.account, account);
  assert.equal(grant.used, false);
  
  const validation = validateGrant(grant.grantId, action, account);
  assert.equal(validation.valid, true);
});

test('host-state: validate grant with wrong action fails', () => {
  const action = { type: 'drive.createFolder', params: { name: 'test' } };
  const wrongAction = { type: 'drive.createFolder', params: { name: 'wrong' } };
  const account = 'test@example.com';
  const expiresAt = new Date(Date.now() + 3600000);
  
  const grant = createGrant(action, account, expiresAt);
  const validation = validateGrant(grant.grantId, wrongAction, account);
  
  assert.equal(validation.valid, false);
  assert.equal(validation.reason, 'Action hash mismatch');
});

test('host-state: validate grant with wrong account fails', () => {
  const action = { type: 'drive.createFolder', params: { name: 'test' } };
  const account = 'test@example.com';
  const wrongAccount = 'wrong@example.com';
  const expiresAt = new Date(Date.now() + 3600000);
  
  const grant = createGrant(action, account, expiresAt);
  const validation = validateGrant(grant.grantId, action, wrongAccount);
  
  assert.equal(validation.valid, false);
  assert.equal(validation.reason, 'Account mismatch');
});

test('host-state: validate expired grant fails', () => {
  const action = { type: 'drive.createFolder', params: { name: 'test' } };
  const account = 'test@example.com';
  const expiresAt = new Date(Date.now() - 1000); // Already expired
  
  const grant = createGrant(action, account, expiresAt);
  const validation = validateGrant(grant.grantId, action, account);
  
  assert.equal(validation.valid, false);
  assert.equal(validation.reason, 'Grant expired');
});

test('host-state: mark grant as used', () => {
  const action = { type: 'drive.createFolder', params: { name: 'test' } };
  const account = 'test@example.com';
  const expiresAt = new Date(Date.now() + 3600000);
  
  const grant = createGrant(action, account, expiresAt);
  const receiptId = 'test-receipt-123';
  
  const marked = markGrantUsed(grant.grantId, receiptId);
  assert.equal(marked.used, true);
  assert.equal(marked.receiptId, receiptId);
  
  // Trying to use it again should fail
  const validation = validateGrant(grant.grantId, action, account);
  assert.equal(validation.valid, false);
  assert.equal(validation.reason, 'Grant already used');
});
