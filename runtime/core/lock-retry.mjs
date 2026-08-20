export function isLockContention(error, platform = process.platform) {
  return error?.code === "EEXIST" || (platform === "win32" && error?.code === "EPERM");
}
