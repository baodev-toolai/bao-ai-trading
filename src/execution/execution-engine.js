/**
 * Execution Engine
 * Order Management · Multi-Account (stub) · Multi-Broker (stub) · Paper fills
 * LIVE execution is intentionally disabled.
 */

const paperAccounts = new Map();

function getOrCreatePaperAccount(sessionId, initialEquity = 10000) {
  if (!paperAccounts.has(sessionId)) {
    paperAccounts.set(sessionId, {
      sessionId,
      equity: initialEquity,
      balance: initialEquity,
      cash: initialEquity,
      positions: [],
      fills: [],
      realizedPnl: 0,
      createdAt: new Date().toISOString()
    });
  }
  return paperAccounts.get(sessionId);
}

function executePaper(input = {}) {
  const {
    signal,
    decision,
    riskResult,
    account = {},
    sessionId = "default"
  } = input;

  if (!decision || !(["BUY", "SELL"].includes(decision.action))) {
    return { success: false, executed: false, message: "Decision not actionable" };
  }

  if (!riskResult?.approved) {
    return { success: false, executed: false, message: "Risk not approved" };
  }

  const paper = getOrCreatePaperAccount(sessionId, account.equity || 10000);
  const side = decision.action;
  const size = riskResult.positionSize || 0;
  const entry = Number(signal.entry);
  const sl = Number(signal.stopLoss ?? signal.stop_loss);
  const tp1 = Number(signal.takeProfit1 ?? signal.take_profit_1);
  const tp2 = signal.takeProfit2 ?? signal.take_profit_2;

  if (size <= 0 || !Number.isFinite(entry)) {
    return { success: false, executed: false, message: "Invalid size or entry" };
  }

  const notional = size * entry;
  // Simplified cash check for paper
  if (side === "BUY" && notional > paper.cash * 1.5) {
    // Allow leverage-like paper exposure up to 1.5x for demo FX/CFD feel
    return { success: false, executed: false, message: "Insufficient paper buying power" };
  }

  const fill = {
    id: `pf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    symbol: signal.symbol,
    side,
    size,
    price: entry,
    stopLoss: sl,
    takeProfit1: tp1,
    takeProfit2: Number.isFinite(Number(tp2)) ? Number(tp2) : null,
    notional: Number(notional.toFixed(2)),
    riskAmount: riskResult.riskAmount,
    simulated: true,
    broker: "PAPER",
    at: new Date().toISOString(),
    status: "FILLED"
  };

  paper.fills.push(fill);
  paper.positions.push({
    ...fill,
    open: true,
    unrealizedPnl: 0
  });

  if (side === "BUY") {
    paper.cash = Number((paper.cash - notional * 0.01).toFixed(2)); // reserve small margin sim
  }

  return {
    success: true,
    executed: true,
    mode: "PAPER",
    fill,
    accountSnapshot: {
      equity: paper.equity,
      cash: paper.cash,
      openPositions: paper.positions.filter((p) => p.open).length,
      fillsCount: paper.fills.length
    },
    message: "Paper order filled (simulated)"
  };
}

function executeLive() {
  return {
    success: false,
    executed: false,
    mode: "LIVE",
    message: "LIVE execution is disabled. Paper-first policy."
  };
}

function getPaperAccount(sessionId = "default") {
  return paperAccounts.get(sessionId) || null;
}

function listPaperFills(sessionId = "default", limit = 50) {
  const acc = paperAccounts.get(sessionId);
  if (!acc) return [];
  return acc.fills.slice(-limit);
}

module.exports = {
  executePaper,
  executeLive,
  getOrCreatePaperAccount,
  getPaperAccount,
  listPaperFills
};
