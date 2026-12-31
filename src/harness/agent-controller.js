/**
 * AI Harness — Agent Controller
 * Điều phối các agent logic (Macro, Technical, Risk Guard, Order Flow).
 * Hiện tại: rule-based; sẵn sàng gắn LLM.
 */

function runTechnicalAgent(context) {
  const signal = context.signal;
  if (!signal) {
    return { agent: "Technical", bias: "NEUTRAL", confidence: 0, note: "No signal" };
  }
  const score = Number(signal.score || 0);
  let bias = "NEUTRAL";
  if (signal.side === "BUY" && score >= 60) bias = "LONG";
  if (signal.side === "SELL" && score >= 60) bias = "SHORT";
  return {
    agent: "Technical",
    bias,
    confidence: Math.min(95, score),
    note: `Score ${score} on ${signal.timeframe || "n/a"}`
  };
}

function runRiskGuardAgent(context, riskResult) {
  if (!riskResult) {
    return { agent: "RiskGuard", bias: "HOLD", confidence: 0, note: "No risk result" };
  }
  if (!riskResult.approved) {
    return {
      agent: "RiskGuard",
      bias: "REJECT",
      confidence: 90,
      note: riskResult.reasons?.join("; ") || "Risk rejected"
    };
  }
  return {
    agent: "RiskGuard",
    bias: "PASS",
    confidence: 85,
    note: `RR ${riskResult.rr1 ?? "n/a"}, size ${riskResult.positionSize ?? "n/a"}`
  };
}

function runMacroAgent(context) {
  const regime = context.market?.regime || "UNKNOWN";
  return {
    agent: "Macro",
    bias: regime === "BULLISH" ? "LONG" : regime === "BEARISH" ? "SHORT" : "NEUTRAL",
    confidence: regime === "UNKNOWN" ? 40 : 70,
    note: `Regime: ${regime}`
  };
}

function runOrderFlowAgent(context) {
  return {
    agent: "OrderFlow",
    bias: "NEUTRAL",
    confidence: 50,
    note: "Order flow not connected (placeholder)"
  };
}

function runAllAgents(context, riskResult = null) {
  const agents = [
    runTechnicalAgent(context),
    runMacroAgent(context),
    runOrderFlowAgent(context),
    runRiskGuardAgent(context, riskResult)
  ];

  const votes = { LONG: 0, SHORT: 0, NEUTRAL: 0, PASS: 0, REJECT: 0, HOLD: 0 };
  let confSum = 0;
  for (const a of agents) {
    votes[a.bias] = (votes[a.bias] || 0) + 1;
    confSum += a.confidence;
  }

  let consensus = "NEUTRAL";
  if (votes.LONG >= 2 && votes.REJECT === 0) consensus = "LONG";
  if (votes.SHORT >= 2 && votes.REJECT === 0) consensus = "SHORT";
  if (votes.REJECT > 0) consensus = "REJECT";

  return {
    agents,
    consensus,
    averageConfidence: Math.round(confSum / agents.length),
    votes
  };
}

module.exports = {
  runTechnicalAgent,
  runMacroAgent,
  runOrderFlowAgent,
  runRiskGuardAgent,
  runAllAgents
};
