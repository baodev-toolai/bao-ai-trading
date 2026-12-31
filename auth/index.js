/**
 * Auth facade for Bảo AI Trading
 */

const {
  Role,
  Permission,
  hasPermission,
  requirePermission,
} = require("./roles");

/**
 * Create a simple principal object.
 * In Phase 1 we use a static / env-based founder id.
 * Later this will be replaced by real session tokens from BaoXtra AuthService.
 */
function createPrincipal({ id, role }) {
  if (!id || !role) {
    throw new Error("principal requires id and role");
  }
  return Object.freeze({ id, role });
}

/**
 * Bootstrap principal for the current process.
 * Default = SYSTEM (for automated pipeline).
 * Founder can be injected via env when needed.
 */
function getProcessPrincipal() {
  const role = process.env.BAO_PRINCIPAL_ROLE || Role.SYSTEM;
  const id = process.env.BAO_PRINCIPAL_ID || "system-pipeline";
  return createPrincipal({ id, role });
}

module.exports = {
  Role,
  Permission,
  hasPermission,
  requirePermission,
  createPrincipal,
  getProcessPrincipal,
};
