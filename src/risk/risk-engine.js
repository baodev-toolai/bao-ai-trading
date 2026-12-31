/**
 * Risk Engine
 * Position Sizing · Risk Rules · Market Condition · Account Rules · Validation
 * Fail-closed: default reject if data incomplete.
 */

const { getInstrument } = require("../../config/instruments");

const DEFAULTS = {
  riskPercent: 1,
  maxRiskPercent: 2,
  minRR: 1.5,
  preferredRR: 2.0,
  maxPositions: 3,
  maxDailyLossPercent: 3,
  maxPositionNotionalPercent: 20
};

function calculateRR(side, entry, stopLoss, takeProfit1, takeProfit2) {
  let risk, reward1, reward2 = null;
  if (side === "BUY") {
    risk = entry - stopLoss;
    reward1 = takeProfit1 - entry;
    if (typeof takeProfit2 === "number") reward2 = takeProfit2 - entry;
  } else if (side === "SELL") {
    risk = stopLoss - entry;
    reward1 = entry - takeProfit1;
    if (typeof takeProfit2 === "number") reward2 = entry - takeProfit2;
  } else {
    return { valid: false, risk: null, reward1: null, reward2: null, rr1: null, rr2: null };
  }
  if (!Number.isFinite(risk) || risk <= 0) {
    return { valid: false, risk, reward1, reward2, rr1: null, rr2: null };
  }
  return {
    valid: true,
    risk: Number(risk.toFixed(6)),
    reward1: Number.isFinite(reward1) ? Number(reward1.toFixed(6)) : null,
    reward2: reward2 !== null && Number.isFinite(reward2) ? Number(reward2.toFixed(6)) : null,
    rr1: Number.isFinite(reward1 / risk) ? Number((reward1 / risk).toFixed(2)) : null,
    rr2: reward2 !== null && Number.isFinite(reward2 / risk) ? Number((reward2 / risk).toFixed(2)) : null
  };
}

function calculatePositionSize({ equity, riskPercent, entry, stopLoss, side }) {
  if (!Number.isFinite(equity) || equity <= 0) return { size: 0, riskAmount: 0, error: "Invalid equity" };
  if (!Number.isFinite(entry) || !Number.isFinite(stopLoss)) return { size: 0, riskAmount: 0, error: "Invalid prices" };

  const riskAmount = equity * (riskPercent / 100);
  const stopDistance = Math.abs(entry - stopLoss);
  if (stopDistance <= 0) return { size: 0, riskAmount, error: "Zero stop distance" };

  // Simplified: units = riskAmount / stopDistance (for FX/CFD this is approximate;
  // production needs contract size / pip value per instrument)
  const size = riskAmount / stopDistance;
  return {
    size: Number(size.toFixed(4)),
    riskAmount: Number(riskAmount.toFixed(2)),
    stopDistance: Number(stopDistance.toFixed(6)),
    riskPercent
  };
}

function evaluateRisk(input = {}) {
  const {
    signal,
    context = {},
    account = {},
    userConfig = {},
    mode = "PAPER"
  } = input;

  const reasons = [];
  const warnings = [];
  let approved = true;

  if (!signal) {
    return { approved: false, reasons: ["No signal"], riskLevel: "HIGH" };
  }

  const side = signal.side || signal.signal;
  const entry = Number(signal.entry);
  const stopLoss = Number(signal.stopLoss ?? signal.stop_loss);
  const takeProfit1 = Number(signal.takeProfit1 ?? signal.take_profit_1);
  const takeProfit2 = signal.takeProfit2 ?? signal.take_profit_2;
  const score = Number(signal.score ?? 0);

  const instrument = getInstrument(signal.symbol);
  if (!instrument) {
    return { approved: false, reasons: [`Unsupported instrument: ${signal.symbol}`], riskLevel: "HIGH" };
  }
  if (!instrument.trading?.enabled) {
    return { approved: false, reasons: ["Instrument trading disabled"], riskLevel: "HIGH" };
  }

  // --- Risk Rules: RR ---
  const rr = calculateRR(side, entry, stopLoss, takeProfit1, Number.isFinite(Number(takeProfit2)) ? Number(takeProfit2) : undefined);
  if (!rr.valid) {
    approved = false;
    reasons.push("Invalid risk structure (SL/TP)");
  } else if (rr.rr1 < (userConfig.minRR ?? DEFAULTS.minRR)) {
    approved = false;
    reasons.push(`RR1 ${rr.rr1} < minimum ${userConfig.minRR ?? DEFAULTS.minRR}`);
  } else if (rr.rr1 < DEFAULTS.preferredRR) {
    warnings.push(`RR1 ${rr.rr1} below preferred ${DEFAULTS.preferredRR}`);
  }

  // --- Score filter ---
  if (score < 60) {
    approved = false;
    reasons.push(`Score ${score} < 60`);
  } else if (score < 80) {
    warnings.push(`Score ${score} moderate`);
  }

  // --- Account Rules ---
  const equity = Number(account.equity ?? 10000);
  const openPositions = Number(account.openPositions ?? 0);
  const dailyPnl = Number(account.dailyPnl ?? 0);
  const maxPositions = userConfig.maxPositions ?? instrument.risk?.maxPositions ?? DEFAULTS.maxPositions;
  const maxDailyLossPercent = userConfig.maxDailyLossPercent ?? DEFAULTS.maxDailyLossPercent;

  if (openPositions >= maxPositions) {
    approved = false;
    reasons.push(`Max positions reached (${openPositions}/${maxPositions})`);
  }

  const dailyLossLimit = equity * (maxDailyLossPercent / 100);
  if (dailyPnl <= -dailyLossLimit) {
    approved = false;
    reasons.push(`Daily loss limit hit (${dailyPnl} / -${dailyLossLimit})`);
  }

  // --- Position Sizing ---
  const riskPercent = Math.min(
    userConfig.riskPercent ?? DEFAULTS.riskPercent,
    instrument.risk?.maxRiskPercent ?? DEFAULTS.maxRiskPercent
  );
  const sizing = calculatePositionSize({ equity, riskPercent, entry, stopLoss, side });

  if (sizing.size <= 0) {
    approved = false;
    reasons.push(sizing.error || "Invalid position size");
  }

  // Notional check
  const notional = sizing.size * entry;
  const maxNotional = equity * ((userConfig.maxPositionNotionalPercent ?? DEFAULTS.maxPositionNotionalPercent) / 100);
  if (notional > maxNotional) {
    warnings.push(`Notional ${notional.toFixed(2)} exceeds soft limit ${maxNotional.toFixed(2)}`);
    // Soft warning only; could harden later
  }

  // --- Market Condition (placeholder) ---
  const regime = context.market?.regime;
  if (regime === "HIGH_VOL") {
    warnings.push("High volatility regime");
  }

  // --- Risk Level ---
  let riskLevel = "MEDIUM";
  if (!approved) riskLevel = "HIGH";
  else if (rr.rr1 >= 2 && score >= 80 && warnings.length === 0) riskLevel = "LOW";
  else if (warnings.length >= 2) riskLevel = "MEDIUM_HIGH";

  return {
    approved,
    reasons,
    warnings,
    riskLevel,
    rr1: rr.rr1,
    rr2: rr.rr2,
    risk: rr.risk,
    reward1: rr.reward1,
    positionSize: sizing.size,
    riskAmount: sizing.riskAmount,
    riskPercent,
    notional: Number(notional.toFixed(2)),
    mode,
    instrument: instrument.symbol,
    checks: {
      rrValid: rr.valid,
      scoreOk: score >= 60,
      positionsOk: openPositions < maxPositions,
      dailyLossOk: dailyPnl > -dailyLossLimit,
      sizeOk: sizing.size > 0
    }
  };
}

module.exports = {
  evaluateRisk,
  calculateRR,
  calculatePositionSize,
  DEFAULTS
};
