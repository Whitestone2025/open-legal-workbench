const SAFE_EXACT = new Set([
  "PATH", "LANG", "LC_ALL", "LC_CTYPE", "SHELL", "TERM", "TMPDIR",
  "USER", "LOGNAME", "SSH_AUTH_SOCK", "COLORTERM", "TERM_PROGRAM",
  "TERM_PROGRAM_VERSION", "XPC_FLAGS", "XPC_SERVICE_NAME"
]);

export function isolatedProcessEnvironment(parent = {}, overrides = {}) {
  const output = {};
  for (const [key, value] of Object.entries(parent)) {
    if (SAFE_EXACT.has(key) || key.startsWith("LC_") || key.startsWith("OLW_")) output[key] = value;
  }
  return Object.freeze({ ...output, ...overrides });
}
