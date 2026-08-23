#!/usr/bin/env node
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { verifySharedAuthBlocked, verifyProviderAuth } from '../runtime/security/provider-auth.mjs';
import { verifyNemoClawAttestation, verifyPrepareOnlyMode } from '../runtime/security/nemoclaw-attestation.mjs';
import { detectLegacyGoogleState, verifyGoogleStateMigration } from '../runtime/security/google-state-migration.mjs';
import { isolatedProcessEnvironment } from '../runtime/hermes/environment-policy.mjs';

const profileRoot = process.argv[2] || process.env.OLW_PROFILE_ROOT || './olw-home';

console.log('🔍 Open Legal Workbench - Doctor Integral\n');

const results = {
  environment: checkEnvironment(),
  providerAuth: checkProviderAuth(),
  nemoclaw: checkNemoClaw(),
  googleState: checkGoogleState(),
  prepareOnly: checkPrepareOnly()
};

const allPassed = Object.values(results).every(r => r.passed);

console.log('\n' + '='.repeat(60));
console.log(allPassed ? '✅ All checks passed' : '❌ Some checks failed');
console.log('='.repeat(60));

process.exit(allPassed ? 0 : 1);

function checkEnvironment() {
  console.log('1️⃣  Checking environment isolation...');
  
  const testEnv = {
    PATH: '/usr/bin:/bin:/opt/bin:/var/lib',
    OLW_GOG_KEYRING_PASSWORD: 'filter-test-value',
    GOOGLE_APPLICATION_CREDENTIALS: 'filter-test-value',
    HOME: '/var/lib'
  };
  
  const isolated = isolatedProcessEnvironment(testEnv);
  
  const checks = {
    keyringCredentialFiltered: !isolated.OLW_GOG_KEYRING_PASSWORD,
    googleCredentialsFiltered: !isolated.GOOGLE_APPLICATION_CREDENTIALS,
    gogPathFiltered: !isolated.PATH.includes('/gog'),
    hermesPathFiltered: !isolated.PATH.includes('.hermes-welaw/gog')
  };
  
  const passed = Object.values(checks).every(v => v);
  
  console.log(`   Keyring password filtered: ${checks.keyringCredentialFiltered ? '✅' : '❌'}`);
  console.log(`   Google credentials filtered: ${checks.googleCredentialsFiltered ? '✅' : '❌'}`);
  console.log(`   Gog path filtered: ${checks.gogPathFiltered ? '✅' : '❌'}`);
  console.log(`   Hermes-welaw path filtered: ${checks.hermesPathFiltered ? '✅' : '❌'}`);
  
  return { passed, checks };
}

function checkProviderAuth() {
  console.log('\n2️⃣  Checking provider authentication isolation...');
  
  const sharedCheck = verifySharedAuthBlocked(profileRoot);
  const googleAuth = verifyProviderAuth(profileRoot, 'google');
  
  const checks = {
    sharedAuthBlocked: sharedCheck.blocked,
    googleAuthExists: googleAuth.authenticated
  };
  
  const passed = checks.sharedAuthBlocked;
  
  console.log(`   Shared auth blocked: ${checks.sharedAuthBlocked ? '✅' : '❌'}`);
  console.log(`   Google provider auth: ${checks.googleAuthExists ? '✅' : '⚠️  Not configured'}`);
  
  return { passed, checks };
}

function checkNemoClaw() {
  console.log('\n3️⃣  Checking NemoClaw attestation...');
  
  const attestationPath = join(profileRoot, 'state', 'nemoclaw-attestation.json');
  const result = verifyNemoClawAttestation(attestationPath);
  
  const checks = {
    attestationValid: result.valid,
    reason: result.reason
  };
  
  const passed = result.valid;
  
  console.log(`   Attestation valid: ${checks.attestationValid ? '✅' : '❌'}`);
  if (!passed) {
    console.log(`   Reason: ${checks.reason}`);
  }
  
  return { passed, checks };
}

function checkGoogleState() {
  console.log('\n4️⃣  Checking Google state migration...');
  
  const legacy = detectLegacyGoogleState(profileRoot);
  const migration = verifyGoogleStateMigration(profileRoot);
  
  const checks = {
    legacyStateExists: legacy.needsMigration,
    migrationVerified: migration.verified,
    issues: migration.issues
  };
  
  const passed = !legacy.needsMigration || migration.verified;
  
  if (legacy.needsMigration) {
    console.log(`   Legacy state detected: ⚠️  Migration needed`);
    console.log(`   Migration verified: ${checks.migrationVerified ? '✅' : '❌'}`);
    if (checks.issues.length > 0) {
      console.log(`   Issues: ${checks.issues.join(', ')}`);
    }
  } else {
    console.log(`   No legacy state: ✅`);
  }
  
  return { passed, checks };
}

function checkPrepareOnly() {
  console.log('\n5️⃣  Checking prepare-only mode...');
  
  const result = verifyPrepareOnlyMode();
  
  const checks = {
    mode: result.mode,
    verified: result.verified
  };
  
  const passed = result.verified;
  
  console.log(`   Mode: ${checks.mode}`);
  console.log(`   Verified: ${checks.verified ? '✅' : '❌'}`);
  
  return { passed, checks };
}
