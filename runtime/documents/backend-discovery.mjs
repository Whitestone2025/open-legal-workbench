import { existsSync } from 'fs';
import { join } from 'path';
import { execSync } from 'child_process';

/**
 * Descubrimiento portable de backends de renderizado (LibreOffice, Poppler).
 * Busca en ubicaciones estándar de cada sistema operativo.
 */

export function discoverLibreOffice() {
  const candidates = [];
  
  // macOS
  if (process.platform === 'darwin') {
    candidates.push('/Applications/LibreOffice.app/Contents/MacOS/soffice');
    candidates.push('/usr/local/bin/soffice');
  }
  
  // Linux
  if (process.platform === 'linux') {
    candidates.push('/usr/bin/soffice');
    candidates.push('/usr/lib/libreoffice/program/soffice');
  }
  
  // Windows
  if (process.platform === 'win32') {
    candidates.push('C:\\Program Files\\LibreOffice\\program\\soffice.exe');
    candidates.push('C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe');
  }
  
  // Buscar en PATH
  try {
    const which = process.platform === 'win32' ? 'where' : 'which';
    const result = execSync(`${which} soffice`, { encoding: 'utf-8', stdio: ['pipe', 'pipe', 'ignore'] }).trim();
    if (result) candidates.unshift(result);
  } catch (e) {
    // No está en PATH
  }
  
  // Verificar existencia
  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return {
        found: true,
        path: candidate,
        portable: true
      };
    }
  }
  
  return {
    found: false,
    message: 'LibreOffice not found. Install from https://www.libreoffice.org/'
  };
}

export function discoverPoppler() {
  const candidates = {
    pdftotext: [],
    pdftoppm: [],
    pdfinfo: []
  };
  
  // macOS (Homebrew)
  if (process.platform === 'darwin') {
    const brewPaths = ['/usr/local/bin', '/opt/homebrew/bin'];
    for (const bin of brewPaths) {
      candidates.pdftotext.push(join(bin, 'pdftotext'));
      candidates.pdftoppm.push(join(bin, 'pdftoppm'));
      candidates.pdfinfo.push(join(bin, 'pdfinfo'));
    }
  }
  
  // Linux
  if (process.platform === 'linux') {
    candidates.pdftotext.push('/usr/bin/pdftotext');
    candidates.pdftoppm.push('/usr/bin/pdftoppm');
    candidates.pdfinfo.push('/usr/bin/pdfinfo');
  }
  
  // Windows
  if (process.platform === 'win32') {
    candidates.pdftotext.push('C:\\Program Files\\poppler\\bin\\pdftotext.exe');
    candidates.pdftoppm.push('C:\\Program Files\\poppler\\bin\\pdftoppm.exe');
    candidates.pdfinfo.push('C:\\Program Files\\poppler\\bin\\pdfinfo.exe');
  }
  
  // Buscar en PATH
  const tools = ['pdftotext', 'pdftoppm', 'pdfinfo'];
  for (const tool of tools) {
    try {
      const which = process.platform === 'win32' ? 'where' : 'which';
      const result = execSync(`${which} ${tool}`, { encoding: 'utf-8', stdio: ['pipe', 'pipe', 'ignore'] }).trim();
      if (result) candidates[tool].unshift(result);
    } catch (e) {
      // No está en PATH
    }
  }
  
  // Verificar existencia
  const result = {
    pdftotext: { found: false },
    pdftoppm: { found: false },
    pdfinfo: { found: false }
  };
  
  for (const tool of tools) {
    for (const candidate of candidates[tool]) {
      if (existsSync(candidate)) {
        result[tool] = { found: true, path: candidate };
        break;
      }
    }
  }
  
  const allFound = result.pdftotext.found && result.pdftoppm.found && result.pdfinfo.found;
  
  return {
    found: allFound,
    tools: result,
    message: allFound ? null : 'Poppler not fully installed. Install from https://poppler.freedesktop.org/'
  };
}

export function discoverAllBackends() {
  const libreoffice = discoverLibreOffice();
  const poppler = discoverPoppler();
  
  return {
    libreoffice,
    poppler,
    allReady: libreoffice.found && poppler.found
  };
}
