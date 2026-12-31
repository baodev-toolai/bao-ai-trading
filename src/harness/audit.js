/**
 * AI Harness — Audit
 * Ghi log quyết định & sự kiện quan trọng.
 */

const auditLog = [];
const MAX_ENTRIES = 5000;

function audit(event) {
  const entry = {
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    at: new Date().toISOString(),
    ...event
  };
  auditLog.push(entry);
  if (auditLog.length > MAX_ENTRIES) auditLog.shift();

  const level = event.level || "info";
  const prefix = level === "error" ? "[ERROR]" : level === "warn" ? "[WARN]" : "[AUDIT]";
  console.log(`${prefix} ${entry.at} | ${entry.type || "event"} | ${entry.message || ""}`);

  return entry;
}

function getAuditLog(filter = {}) {
  let list = [...auditLog];
  if (filter.type) list = list.filter((e) => e.type === filter.type);
  if (filter.sessionId) list = list.filter((e) => e.sessionId === filter.sessionId);
  if (filter.since) list = list.filter((e) => e.at >= filter.since);
  const limit = filter.limit || 100;
  return list.slice(-limit);
}

function clearAuditLog() {
  auditLog.length = 0;
}

module.exports = {
  audit,
  getAuditLog,
  clearAuditLog
};
