/**
 * AI Harness — Tool Manager
 * Đăng ký và gọi MCP-style tools (market, broker, analysis, utility).
 */

const tools = new Map();

function registerTool(name, handler, meta = {}) {
  if (typeof handler !== "function") {
    throw new Error(`Tool handler for ${name} must be a function`);
  }
  tools.set(name, {
    name,
    handler,
    description: meta.description || "",
    category: meta.category || "utility",
    requiresPermission: meta.requiresPermission || false
  });
}

function listTools(category = null) {
  const all = Array.from(tools.values()).map(({ name, description, category: c, requiresPermission }) => ({
    name,
    description,
    category: c,
    requiresPermission
  }));
  if (!category) return all;
  return all.filter((t) => t.category === category);
}

async function callTool(name, args = {}, context = {}) {
  const tool = tools.get(name);
  if (!tool) {
    return { success: false, error: `Unknown tool: ${name}` };
  }
  if (tool.requiresPermission && !context.permissionGranted) {
    return { success: false, error: `Permission required for tool: ${name}` };
  }
  try {
    const result = await tool.handler(args, context);
    return { success: true, tool: name, result };
  } catch (err) {
    return {
      success: false,
      tool: name,
      error: err.message || String(err)
    };
  }
}

registerTool(
  "market.get_instrument",
  (args) => {
    const { getInstrument } = require("../../config/instruments");
    const inst = getInstrument(args.symbol);
    if (!inst) throw new Error(`Instrument not found: ${args.symbol}`);
    return inst;
  },
  { category: "market", description: "Get instrument metadata" }
);

registerTool(
  "market.list_instruments",
  (args) => {
    const { getSupportedInstruments, getInstrumentsByAssetClass } = require("../../config/instruments");
    if (args.assetClass) return getInstrumentsByAssetClass(args.assetClass);
    return getSupportedInstruments();
  },
  { category: "market", description: "List supported instruments" }
);

registerTool(
  "analysis.calculate_rr",
  (args) => {
    const { side, entry, stopLoss, takeProfit1, takeProfit2 } = args;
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
      throw new Error("side must be BUY or SELL");
    }
    if (!Number.isFinite(risk) || risk <= 0) {
      return { valid: false, risk, reward1, reward2, rr1: null, rr2: null };
    }
    return {
      valid: true,
      risk: Number(risk.toFixed(5)),
      reward1: Number.isFinite(reward1) ? Number(reward1.toFixed(5)) : null,
      reward2: reward2 !== null && Number.isFinite(reward2) ? Number(reward2.toFixed(5)) : null,
      rr1: Number.isFinite(reward1 / risk) ? Number((reward1 / risk).toFixed(2)) : null,
      rr2: reward2 !== null && Number.isFinite(reward2 / risk) ? Number((reward2 / risk).toFixed(2)) : null
    };
  },
  { category: "analysis", description: "Calculate risk/reward ratios" }
);

registerTool(
  "utility.now",
  () => ({ iso: new Date().toISOString(), unix: Date.now() }),
  { category: "utility", description: "Current timestamp" }
);

module.exports = {
  registerTool,
  listTools,
  callTool
};
