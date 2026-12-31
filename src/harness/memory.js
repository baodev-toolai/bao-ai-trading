/**
 * AI Harness — Memory
 * Bộ nhớ ngắn hạn (session) + hook dài hạn.
 */

const shortTerm = new Map();
const longTerm = [];

const MAX_SHORT = 200;
const MAX_LONG = 2000;

function remember(sessionId, event) {
  const entry = {
    ...event,
    at: new Date().toISOString()
  };

  if (!shortTerm.has(sessionId)) shortTerm.set(sessionId, []);
  const list = shortTerm.get(sessionId);
  list.push(entry);
  if (list.length > MAX_SHORT) list.shift();

  longTerm.push({ sessionId, ...entry });
  if (longTerm.length > MAX_LONG) longTerm.shift();

  return entry;
}

function recall(sessionId, limit = 20) {
  const list = shortTerm.get(sessionId) || [];
  return list.slice(-limit);
}

function recallByType(sessionId, type, limit = 10) {
  return recall(sessionId, 100)
    .filter((e) => e.type === type)
    .slice(-limit);
}

function getLongTerm(limit = 50) {
  return longTerm.slice(-limit);
}

function clearShortTerm(sessionId) {
  shortTerm.delete(sessionId);
}

module.exports = {
  remember,
  recall,
  recallByType,
  getLongTerm,
  clearShortTerm
};
