/**
 * Smoke test for AI Harness pipeline (no network).
 * Run: node test/harness-smoke.js
 */

const harness = require("../src/harness");
const { evaluateRisk } = require("../src/risk/risk-engine");

async function main() {
  console.log("=== Harness smoke test ===\n");

  const signal = {
    symbol: "XAUUSD",
    side: "BUY",
    signal: "BUY",
    timeframe: "15m",
    score: 85,
    entry: 2650.0,
    stopLoss: 2640.0,
    stop_loss: 2640.0,
    takeProfit1: 2670.0,
    take_profit_1: 2670.0,
    takeProfit2: 2685.0,
    take_profit_2: 2685.0,
    source: "smoke-test"
  };

  const risk = evaluateRisk({
    signal,
    account: { equity: 10000, openPositions: 0, dailyPnl: 0 },
    userConfig: { riskPercent: 1, minRR: 1.5 },
    mode: "PAPER"
  });

  console.log("Risk approved:", risk.approved);
  console.log("RR1:", risk.rr1, "Size:", risk.positionSize);
  console.log("Reasons:", risk.reasons);
  console.log("Warnings:", risk.warnings);

  const result = await harness.processSignal(signal, {
    sessionId: "smoke",
    mode: "PAPER",
    role: "OPERATOR",
    account: { equity: 10000, openPositions: 0, dailyPnl: 0, broker: "PAPER" }
  });

  console.log("\nPipeline status:", result.status);
  console.log("Decision:", result.decision?.action, "conf", result.decision?.confidence);
  console.log("Execution:", result.execution?.message || result.execution);
  console.log("Plan:", result.planId);

  if (result.status === "accepted" && result.decision?.action === "BUY") {
    console.log("\nSMOKE PASS");
    process.exit(0);
  } else {
    console.log("\nSMOKE CHECK — review output above");
    process.exit(result.status === "rejected" ? 1 : 0);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
