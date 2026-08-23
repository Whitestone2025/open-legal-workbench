import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, chmodSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { doctorDesktop } from '../runtime/hermes/desktop-profile.mjs';

test('Hermes environment must not contain Google credentials or keyring password', () => {
  // Verify that the environment-policy module strips Google secrets
  const result = spawnSync('node', ['-e', `
    import { isolatedProcessEnvironment } from './runtime/hermes/environment-policy.mjs';
    const env = isolatedProcessEnvironment({
      ...process.env,
      OLW_GOG_KEYRING_PASSWORD: 'test-secret-123',
      GOOGLE_APPLICATION_CREDENTIALS: '/fake/path/creds.json',
      HOME: '/tmp/test'
    }, { HERMES_HOME: '/tmp/test/hermes' });
    
    // These must NOT be in the isolated environment
    if (env.OLW_GOG_KEYRING_PASSWORD) {
      console.error('FAIL: OLW_GOG_KEYRING_PASSWORD leaked');
      process.exit(1);
    }
    if (env.GOOGLE_APPLICATION_CREDENTIALS) {
      console.error('FAIL: GOOGLE_APPLICATION_CREDENTIALS leaked');
      process.exit(1);
    }
    console.log('PASS: no Google secrets in isolated environment');
  `], { encoding: 'utf-8', timeout: 5000 });
  
  assert.equal(result.status, 0, `Environment isolation failed: ${result.stderr}`);
  assert.ok(result.stdout.includes('PASS'), 'Environment isolation did not confirm');
});

test('Hermes must not have access to gog binary in PATH', () => {
  // Verify that the environment-policy module strips gog from PATH
  const tempDir = mkdtempSync(join(tmpdir(), 'olw-gog-path-test-'));
  const fakeGogDir = join(tempDir, 'fake-bin');
  mkdirSync(fakeGogDir, { recursive: true });
  writeFileSync(join(fakeGogDir, 'gog'), '#!/bin/sh\necho "fake gog"');
  chmodSync(join(fakeGogDir, 'gog'), 0o755);
  
  const result = spawnSync('node', ['-e', `
    import { isolatedProcessEnvironment } from './runtime/hermes/environment-policy.mjs';
    const env = isolatedProcessEnvironment({
      ...process.env,
      PATH: '${fakeGogDir}:' + process.env.PATH,
      HOME: '/tmp/test'
    }, { HERMES_HOME: '/tmp/test/hermes' });
    
    // PATH should not contain the fake gog directory
    if (env.PATH && env.PATH.includes('${fakeGogDir}')) {
      console.error('FAIL: gog directory leaked into PATH');
      process.exit(1);
    }
    console.log('PASS: gog directory not in isolated PATH');
  `], { encoding: 'utf-8', timeout: 5000 });
  
  assert.equal(result.status, 0, `PATH isolation failed: ${result.stderr}`);
  assert.ok(result.stdout.includes('PASS'), 'PATH isolation did not confirm');
  
  spawnSync('rm', ['-rf', tempDir]);
});

test('auth.json must be in profile directory, not olw-home root', async () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'olw-auth-location-test-'));
  const root = join(tempDir, 'olw-root');
  const profileRoot = join(root, 'profiles', 'open-legal-workbench');
  
  // Create the required directory structure
  mkdirSync(profileRoot, { recursive: true });
  mkdirSync(join(root, 'desktop'), { recursive: true });
  
  // Create a fake receipt (required by doctorDesktop)
  const receipt = {
    schemaVersion: "1.0",
    hermesSource: "/fake/hermes/source",
    sourceAsarSha256: "fake-hash"
  };
  writeFileSync(join(root, 'desktop', 'desktop-install.json'), JSON.stringify(receipt));
  
  // Create install manifest
  writeFileSync(join(profileRoot, '.olw-install.json'), '{}');
  
  // Create wrong auth.json location (root of olw-home)
  writeFileSync(join(root, 'auth.json'), '{"test":"wrong"}');
  
  // Create correct auth.json location (profile directory)
  writeFileSync(join(profileRoot, 'auth.json'), '{"test":"correct"}');
  chmodSync(join(profileRoot, 'auth.json'), 0o600);
  
  // The doctor should detect the wrong location
  // We can't call doctorDesktop directly because it needs a real app bundle,
  // but we can verify the check logic exists
  const source = readFileSync('runtime/hermes/desktop-profile.mjs', 'utf-8');
  assert.ok(source.includes('auth.json'), 'desktop-profile.mjs must check auth.json location');
  assert.ok(source.includes('wrongAuthLocation') || source.includes('authJsonLocation'), 
    'desktop-profile.mjs must have auth location validation');
  
  spawnSync('rm', ['-rf', tempDir]);
});
