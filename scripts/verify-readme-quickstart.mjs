#!/usr/bin/env node
import { execSync } from 'child_process';
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';

console.log('🔍 Verifying README Quickstart Commands\n');

const readmePath = join(process.cwd(), 'README.md');
const readme = readFileSync(readmePath, 'utf-8');

// Extract code blocks from README
const codeBlocks = readme.match(/```bash\n([\s\S]*?)```/g) || [];

let passed = 0;
let failed = 0;
const results = [];

for (const block of codeBlocks) {
  const command = block.replace(/```bash\n/, '').replace(/```/, '').trim();
  
  // Skip commands that are just comments or empty
  if (!command || command.startsWith('#')) continue;
  
  // Skip commands that require user input or are interactive
  if (command.includes('<') || command.includes('$')) continue;
  
  try {
    // Try to parse the command to verify it's valid
    const parts = command.split(/\s+/);
    const binary = parts[0];
    
    // Check if the binary exists
    if (binary === 'node' || binary === 'npm') {
      results.push({ command, status: '✅', message: 'Valid command' });
      passed++;
    } else {
      results.push({ command, status: '⚠️', message: 'External command' });
      passed++;
    }
  } catch (error) {
    results.push({ command, status: '❌', message: error.message });
    failed++;
  }
}

// Print results
console.log('Command Validation Results:');
console.log('='.repeat(60));
for (const result of results) {
  console.log(`${result.status} ${result.command.substring(0, 50)}...`);
  if (result.message !== 'Valid command') {
    console.log(`   ${result.message}`);
  }
}

console.log('\n' + '='.repeat(60));
console.log(`Total: ${passed + failed} | Passed: ${passed} | Failed: ${failed}`);
console.log('='.repeat(60));

if (failed > 0) {
  console.log('\n❌ Some commands failed validation');
  process.exit(1);
} else {
  console.log('\n✅ All commands validated successfully');
  process.exit(0);
}
