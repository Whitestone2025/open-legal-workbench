export class ControlPlaneError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "ControlPlaneError";
    this.code = code;
  }
}

export function assertControl(condition, code, message) {
  if (!condition) throw new ControlPlaneError(code, message);
}
