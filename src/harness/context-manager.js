/**
 * AI Harness — Context Manager
 * Xây dựng ngữ cảnh đầu vào cho Planner / LLM / Risk.
 */

const { getInstrument } = require("../../config/instruments");

function buildContext(input = {}) {
  const {
    signal,
    userConfig = {},
    account = {},
    marketData = {},
    history = [],
    external = {}
  } = input;

  const symbol = signal?.symbol || marketData.symbol || null;
  const instrument = symbol ? getInstrument(symbol) : null;

  return {
    timestamp: new Date().toISOString(),
    instrument: instrument
      ? {
          symbol: instrument.symbol,
          name: instrument.name,
          assetClass: instrument.assetClass,
          market: instrument.market,
          quoteCurrency: instrument.quoteCurrency,
          digits: instrument.price?.digits,
          riskDefaults: instrument.risk
        }
      : null,
    signal: signal
      ? {
          symbol: signal.symbol,
          side: signal.side || signal.signal,
          timeframe: signal.timeframe,
          score: signal.score,
          entry: signal.entry,
          stopLoss: signal.stopLoss || signal.stop_loss,
          takeProfit1: signal.takeProfit1 || signal.take_profit_1,
          takeProfit2: signal.takeProfit2 || signal.take_profit_2,
          source: signal.source
        }
      : null,
    user: {
      riskPercent: userConfig.riskPercent ?? 1,
      maxPositions: userConfig.maxPositions ?? 3,
      maxDailyLossPercent: userConfig.maxDailyLossPercent ?? 3,
      watchlist: userConfig.watchlist || [],
      preferredTimeframes: userConfig.preferredTimeframes || ["15m", "1h", "4h"]
    },
    account: {
      equity: account.equity ?? null,
      balance: account.balance ?? null,
      freeMargin: account.freeMargin ?? null,
      openPositions: account.openPositions ?? 0,
      dailyPnl: account.dailyPnl ?? 0,
      broker: account.broker || "PAPER"
    },
    market: {
      lastPrice: marketData.lastPrice ?? signal?.entry ?? null,
      bid: marketData.bid ?? null,
      ask: marketData.ask ?? null,
      spread: marketData.spread ?? null,
      volatility: marketData.volatility ?? null,
      regime: marketData.regime || "UNKNOWN"
    },
    history: {
      recentDecisions: history.slice(-10),
      count: history.length
    },
    external: {
      news: external.news || [],
      calendar: external.calendar || [],
      sentiment: external.sentiment || null
    }
  };
}

module.exports = {
  buildContext
};
