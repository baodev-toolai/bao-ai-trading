/**
 * AI Harness — Permission
 * Phân quyền: fail-closed. Mặc định từ chối hành động nguy hiểm.
 */

const ROLE_PERMISSIONS = {
  FOUNDER: ["read", "plan", "analyze", "risk", "decide", "paper_execute", "live_execute", "kill_switch", "config"],
  OPERATOR: ["read", "plan", "analyze", "risk", "decide", "paper_execute"],
  AGENT: ["read", "plan", "analyze", "risk"],
  VIEWER: ["read"]
};

function getPermissions(role = "AGENT", mode = "PAPER") {
  const base = ROLE_PERMISSIONS[role] || ROLE_PERMISSIONS.VIEWER;
  if (mode !== "LIVE") {
    return base.filter((p) => p !== "live_execute");
  }
  return base;
}

function can(role, action, mode = "PAPER") {
  const perms = getPermissions(role, mode);
  return perms.includes(action);
}

function assertPermission(role, action, mode = "PAPER") {
  if (!can(role, action, mode)) {
    const err = new Error(`Permission denied: ${role} cannot ${action} in mode ${mode}`);
    err.code = "PERMISSION_DENIED";
    throw err;
  }
  return true;
}

module.exports = {
  ROLE_PERMISSIONS,
  getPermissions,
  can,
  assertPermission
};
