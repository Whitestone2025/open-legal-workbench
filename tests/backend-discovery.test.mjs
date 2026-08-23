import { test } from 'node:test';
import assert from 'node:assert/strict';
import { 
  discoverLibreOffice,
  discoverPoppler,
  discoverAllBackends
} from '../runtime/documents/backend-discovery.mjs';

test('backend-discovery: discoverLibreOffice returns structured result', () => {
  const result = discoverLibreOffice();
  
  assert.ok(typeof result.found === 'boolean');
  assert.ok(result.found === true || typeof result.path === 'string' || typeof result.message === 'string');
});

test('backend-discovery: discoverPoppler returns structured result', () => {
  const result = discoverPoppler();
  
  assert.ok(typeof result.found === 'boolean');
  assert.ok(result.tools);
  assert.ok(typeof result.tools.pdftotext === 'object');
  assert.ok(typeof result.tools.pdftoppm === 'object');
  assert.ok(typeof result.tools.pdfinfo === 'object');
});

test('backend-discovery: discoverAllBackends combines results', () => {
  const result = discoverAllBackends();
  
  assert.ok(result.libreoffice);
  assert.ok(result.poppler);
  assert.ok(typeof result.allReady === 'boolean');
  assert.equal(result.allReady, result.libreoffice.found && result.poppler.found);
});

test('backend-discovery: LibreOffice path is valid if found', () => {
  const result = discoverLibreOffice();
  
  if (result.found) {
    assert.ok(result.path);
    assert.ok(typeof result.path === 'string');
    assert.ok(result.path.length > 0);
  }
});

test('backend-discovery: Poppler tools have consistent structure', () => {
  const result = discoverPoppler();
  
  for (const tool of ['pdftotext', 'pdftoppm', 'pdfinfo']) {
    const toolResult = result.tools[tool];
    assert.ok(typeof toolResult.found === 'boolean');
    
    if (toolResult.found) {
      assert.ok(toolResult.path);
      assert.ok(typeof toolResult.path === 'string');
    }
  }
});
