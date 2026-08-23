import { existsSync } from 'fs';
import { join } from 'path';

const SAFE_EXACT = new Set([
  "PATH", "LANG", "LC_ALL", "LC_CTYPE", "SHELL", "TERM", "TMPDIR",
  "USER", "LOGNAME", "SSH_AUTH_SOCK", "COLORTERM", "TERM_PROGRAM",
  "TERM_PROGRAM_VERSION", "XPC_FLAGS", "XPC_SERVICE_NAME"
]);

// These must NEVER leak into Hermes environment, even if they start with OLW_
const FORBIDDEN_EXACT = new Set([
  "OLW_GOG_KEYRING_PASSWORD",
  "GOOGLE_APPLICATION_CREDENTIALS",
  "GOOGLE_CLIENT_SECRET",
  "GOOGLE_CLIENT_ID",
  "GOOGLE_REFRESH_TOKEN"
]);

// Directories that must be removed from PATH (contain gog or other forbidden binaries)
const FORBIDDEN_PATH_PATTERNS = [
  /\/gog($|\/)/,
  /\/\.hermes-welaw\/gog/,
  /\/keyring/
];

function directoryContainsGog(dirPath) {
  try {
    return existsSync(join(dirPath, 'gog'));
  } catch {
    return false;
  }
}

export function isolatedProcessEnvironment(parent = {}, overrides = {}) {
  const output = {};
  for (const [key, value] of Object.entries(parent)) {
    if (FORBIDDEN_EXACT.has(key)) continue;
    if (key === "PATH") {
      // Filter PATH to remove forbidden directories and directories containing gog
      const paths = value.split(':').filter(p => {
        if (FORBIDDEN_PATH_PATTERNS.some(pattern => pattern.test(p))) return false;
        if (directoryContainsGog(p)) return false;
        return true;
      });
      output[key] = paths.join(':');
    } else if (SAFE_EXACT.has(key) || key.startsWith("LC_") || key.startsWith("OLW_")) {
      output[key] = value;
    }
  }
  return Object.freeze({ ...output, ...overrides });
}
