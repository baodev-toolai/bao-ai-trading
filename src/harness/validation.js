/**
 * AI Harness — Validation
 * Kiểm tra kết quả / quy tắc an toàn trước khi cho phép bước tiếp theo.
 */

function validatePlan(plan) {
  const errors = [];
  if (!plan || !plan.planId) errors.push("Missing planId");
  if (!Array.isArray(plan.tasks) || plan.tasks.length === 0) {
    errors.push("Plan has no tasks");
  }
  return { valid: errors.length === 0, errors };
}

function validateSignalStructure(signal) {
  const errors = [];
  if (!signal) return { valid: false, errors: ["No signal"] };
  if (!signal.symbol) errors.push("Missing symbol");
  const side = signal.side || signal.signal;
  if (!["BUY", "SELL"].includes(side)) errors.push("Invalid side");
  if (typeof signal.entry !== "number" || !Number.isFinite(signal.entry)) {
    errors.push("Invalid entry");
  }
  const sl = signal.stopLoss ?? signal.stop_loss;
  const tp = signal.takeProfit1 ?? signal.take_profit_1;
  if (typeof sl !== "number" || !Number.isFinite(sl)) errors.push("Invalid stop loss");
  if (typeof tp !== "number" || !Number.isFinite(tp)) errors.push("Invalid take profit");
  return { valid: errors.length === 0, errors };
}

function validateRiskResult(riskResult) {
  if (!riskResult) return { valid: false, errors: ["No risk result"] };
  if (riskResult.approved !== true && riskResult.approved !== false) {
    return { valid: false, errors: ["Risk result missing approved flag"] };
  }
  return { valid: true, errors: [] };
}

function validateDecision(decision) {
  const allowed = ["BUY", "SELL", "WAIT", "REJECT"];
  if (!decision || !allowed.includes(decision.action)) {
    return { valid: false, errors: ["Invalid decision action"] };
  }
  return { valid: true, errors: [] };
}

module.exports = {
  validatePlan,
  validateSignalStructure,
  validateRiskResult,
  validateDecision
};
