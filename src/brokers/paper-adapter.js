/**
 * Paper Broker Adapter
 * Unified interface matching future MT5 / OKX / Binance adapters.
 */

const { executePaper, getPaperAccount, listPaperFills } = require("../execution/execution-engine");

const ADAPTER_ID = "PAPER";

function getStatus(sessionId = "default") {
  const acc = getPaperAccount(sessionId);
  return {
    adapter: ADAPTER_ID,
    connected: true,
    mode: "PAPER",
    liveOrders: false,
    account: acc
      ? {
          equity: acc.equity,
          cash: acc.cash,
          openPositions: acc.positions.filter((p) => p.open).length,
          fills: acc.fills.length
        }
      : null
  };
}

async function placeOrder(order, context = {}) {
  // Map generic order → paper execution
  const signal = {
    symbol: order.symbol,
    side: order.side,
    signal: order.side,
    entry: order.price || order.entry,
    stop_loss: order.stopLoss,
    take_profit_1: order.takeProfit1,
    take_profit_2: order.takeProfit2,
    score: order.score || 80
  };
  const decision = {
    action: order.side,
    executionAllowed: true
  };
  const riskResult = {
    approved: true,
    positionSize: order.size || order.quantity || 0.01,
    riskAmount: order.riskAmount || 0
  };
  return executePaper({
    signal,
    decision,
    riskResult,
    account: context.account || {},
    sessionId: context.sessionId || "default"
  });
}

function getPositions(sessionId = "default") {
  const acc = getPaperAccount(sessionId);
  return acc ? acc.positions.filter((p) => p.open) : [];
}

function getFills(sessionId = "default", limit = 50) {
  return listPaperFills(sessionId, limit);
}

module.exports = {
  ADAPTER_ID,
  getStatus,
  placeOrder,
  getPositions,
  getFills
};
