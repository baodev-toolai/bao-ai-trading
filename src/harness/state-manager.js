/**
 * AI Harness — State Manager
 * Quản lý trạng thái phiên làm việc (in-memory + optional persistence hook).
 */

const states = new Map();

function createSession(sessionId, initial = {}) {
  const session = {
    sessionId,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    mode: initial.mode || "PAPER",
    userId: initial.userId || "default",
    activePlanId: null,
    positions: [],
    pendingOrders: [],
    lastDecision: null,
    metrics: {
      signalsReceived: 0,
      signalsAccepted: 0,
      signalsRejected: 0,
      paperFills: 0
    },
    flags: {
      killSwitch: false,
      paused: false
    },
    ...initial
  };
  states.set(sessionId, session);
  return session;
}

function getSession(sessionId) {
  return states.get(sessionId) || null;
}

function updateSession(sessionId, patch = {}) {
  const current = states.get(sessionId);
  if (!current) return null;
  const next = {
    ...current,
    ...patch,
    updatedAt: new Date().toISOString()
  };
  states.set(sessionId, next);
  return next;
}

function setKillSwitch(sessionId, active) {
  const s = getSession(sessionId);
  return updateSession(sessionId, {
    flags: {
      ...(s?.flags || {}),
      killSwitch: !!active
    }
  });
}

function listSessions() {
  return Array.from(states.values());
}

function clearSession(sessionId) {
  return states.delete(sessionId);
}

module.exports = {
  createSession,
  getSession,
  updateSession,
  setKillSwitch,
  listSessions,
  clearSession
};
