/**
 * Broker registry
 * PAPER is always available. MT5 / OKX / Binance are stubs until credentials + review.
 */

const paper = require("./paper-adapter");

const adapters = {
  PAPER: paper
};

function getAdapter(name = "PAPER") {
  const key = String(name).toUpperCase();
  return adapters[key] || null;
}

function listAdapters() {
  return Object.keys(adapters).map((id) => ({
    id,
    live: false,
    status: id === "PAPER" ? "ready" : "not_implemented"
  }));
}

// Stubs for future
const STUBS = ["MT5", "EXNESS", "OKX", "BINANCE", "BYBIT"];
function getStubInfo(name) {
  return {
    id: name,
    live: false,
    status: "not_implemented",
    message: "Adapter scaffold only. Paper-first policy. No live credentials."
  };
}

module.exports = {
  getAdapter,
  listAdapters,
  getStubInfo,
  STUBS
};
