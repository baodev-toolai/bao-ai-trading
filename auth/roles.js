/**
 * Lightweight RBAC for Bảo AI Trading (Phase 1)
 * Aligned with BaoXtra Core principles.
 *
 * Rules:
 * - Only FOUNDER can approve high-risk actions or enable any future live path
 * - Agents / Services cannot approve gates
 * - Kill switch is Founder-only
 */

const Role = Object.freeze({
  FOUNDER: "FOUNDER",
  DELEGATE: "DELEGATE",
  AGENT: "AGENT",
  SERVICE: "SERVICE",
  SYSTEM: "SYSTEM",
});

const Permission = Object.freeze({
  ACCEPT_SIGNAL: "signal:accept",
  REJECT_SIGNAL: "signal:reject",
  READ_EVIDENCE: "evidence:read",
  WRITE_EVIDENCE: "evidence:write",
  KILL_SWITCH: "control:kill_switch",
  RESUME: "control:resume",
  ENABLE_LIVE: "control:enable_live", // future – Founder only
});

const ROLE_PERMISSIONS = Object.freeze({
  [Role.FOUNDER]: new Set([
    Permission.ACCEPT_SIGNAL,
    Permission.REJECT_SIGNAL,
    Permission.READ_EVIDENCE,
    Permission.WRITE_EVIDENCE,
    Permission.KILL_SWITCH,
    Permission.RESUME,
    Permission.ENABLE_LIVE,
  ]),
  [Role.DELEGATE]: new Set([
    Permission.ACCEPT_SIGNAL,
    Permission.REJECT_SIGNAL,
    Permission.READ_EVIDENCE,
  ]),
  [Role.AGENT]: new Set([
    Permission.READ_EVIDENCE,
  ]),
  [Role.SERVICE]: new Set([
    Permission.WRITE_EVIDENCE,
    Permission.READ_EVIDENCE,
  ]),
  [Role.SYSTEM]: new Set([
    Permission.WRITE_EVIDENCE,
    Permission.ACCEPT_SIGNAL,
    Permission.REJECT_SIGNAL,
  ]),
});

function hasPermission(role, permission) {
  const allowed = ROLE_PERMISSIONS[role];
  return allowed ? allowed.has(permission) : false;
}

function requirePermission(role, permission) {
  if (!hasPermission(role, permission)) {
    const err = new Error(`FORBIDDEN: role ${role} does not have ${permission}`);
    err.code = "FORBIDDEN";
    throw err;
  }
}

module.exports = {
  Role,
  Permission,
  ROLE_PERMISSIONS,
  hasPermission,
  requirePermission,
};
