require("dotenv").config();

const express = require("express");

const { normalizeSignal } = require("./core/signal-normalizer");
const { analyzeSignal } = require("./core/signal-analyzer");
const { makeDecision } = require("./core/decision-engine");
const { EvidenceWriter } = require("./evidence");
const { getProcessPrincipal } = require("./auth");

const app = express();
const evidence = new EvidenceWriter();
const principal = getProcessPrincipal();

const PORT = process.env.PORT || 3000;
const WEBHOOK_SECRET = process.env.TRADINGVIEW_SECRET;

// ============================================================
// EXPRESS CONFIG
// ============================================================

app.use(express.json({ limit: "1mb" }));

// ============================================================
// BẢO AI TRADING V2.1 (Phase 1 – Auth + Evidence)
// SIGNAL VALIDATION + RISK + ANALYSIS + DECISION + EVIDENCE
//
// MODE: TEST / PAPER
// EXNESS EXECUTION: DISABLED
// ============================================================

const ALLOWED_SIGNALS = ["BUY", "SELL"];

const ALLOWED_TIMEFRAMES = [
  "1m", "3m", "5m", "15m", "30m", "1h", "4h", "1D"
];

// ============================================================
// HEALTH CHECK
// ============================================================

app.get("/", (req, res) => {
  res.json({
    status: "ok",
    service: "Bao AI Trading",
    version: "V2.1",
    mode: "TEST",
    evidence: "enabled",
    message: "Bao AI Trading V2.1 is running (Phase 1 Auth + Evidence)"
  });
});

// ============================================================
// SIGNAL VALIDATION
// ============================================================

function validateSignal(signal) {
  const errors = [];

  if (!signal || typeof signal !== "object") {
    errors.push("Invalid JSON signal");
    return errors;
  }

  if (!signal.symbol || typeof signal.symbol !== "string") {
    errors.push("Missing symbol");
  }

  if (!ALLOWED_SIGNALS.includes(signal.signal)) {
    errors.push("Signal must be BUY or SELL");
  }

  if (!ALLOWED_TIMEFRAMES.includes(signal.timeframe)) {
    errors.push("Invalid timeframe. Allowed: " + ALLOWED_TIMEFRAMES.join(", "));
  }

  if (typeof signal.score !== "number" || signal.score < 0 || signal.score > 100) {
    errors.push("Score must be between 0 and 100");
  }

  if (typeof signal.entry !== "number") {
    errors.push("Missing or invalid entry");
  }

  if (typeof signal.stop_loss !== "number") {
    errors.push("Missing or invalid stop_loss");
  }

  if (typeof signal.take_profit_1 !== "number") {
    errors.push("Missing or invalid take_profit_1");
  }

  return errors;
}

// ============================================================
// RISK / REWARD CALCULATOR
// ============================================================

function calculateRiskReward(signal) {
  const {
    signal: direction,
    entry,
    stop_loss,
    take_profit_1,
    take_profit_2
  } = signal;

  let risk;
  let reward1;
  let reward2 = null;

  if (direction === "BUY") {
    risk = entry - stop_loss;
    reward1 = take_profit_1 - entry;
    if (typeof take_profit_2 === "number") {
      reward2 = take_profit_2 - entry;
    }
  }

  if (direction === "SELL") {
    risk = stop_loss - entry;
    reward1 = entry - take_profit_1;
    if (typeof take_profit_2 === "number") {
      reward2 = entry - take_profit_2;
    }
  }

  if (typeof risk !== "number" || !Number.isFinite(risk) || risk <= 0) {
    return {
      valid: false,
      risk,
      reward1,
      reward2,
      rr1: null,
      rr2: null
    };
  }

  const rr1 = reward1 / risk;
  const rr2 = reward2 !== null ? reward2 / risk : null;

  return {
    valid: true,
    risk: Number(risk.toFixed(5)),
    reward1: Number.isFinite(reward1) ? Number(reward1.toFixed(5)) : null,
    reward2: reward2 !== null && Number.isFinite(reward2) ? Number(reward2.toFixed(5)) : null,
    rr1: Number.isFinite(rr1) ? Number(rr1.toFixed(2)) : null,
    rr2: rr2 !== null && Number.isFinite(rr2) ? Number(rr2.toFixed(2)) : null
  };
}

// ============================================================
// WEBHOOK
// ============================================================

app.post("/webhook", (req, res) => {

  // ----------------------------------------------------------
  // WEBHOOK AUTHENTICATION
  // ----------------------------------------------------------

  const incomingSecret = req.headers["x-webhook-secret"];

  if (!incomingSecret || incomingSecret !== WEBHOOK_SECRET) {
    return res.status(401).json({
      status: "unauthorized",
      message: "Invalid webhook secret"
    });
  }

  console.log("");
  console.log("========================================");
  console.log("📡 WEBHOOK RECEIVED");
  console.log("========================================");
  console.log("Raw signal:");
  console.log(req.body);

  const signal = req.body;

  // ----------------------------------------------------------
  // STEP 1 – NORMALIZATION
  // ----------------------------------------------------------

  const normalizedResult = normalizeSignal(signal);

  if (!normalizedResult.success) {
    console.log("\n❌ NORMALIZATION FAILED");
    console.log(normalizedResult.errors);

    evidence.recordSignalDecision({
      status: "rejected",
      stage: "normalization",
      errors: normalizedResult.errors,
      principal,
    });

    return res.status(400).json({
      status: "rejected",
      mode: "TEST",
      stage: "normalization",
      errors: normalizedResult.errors
    });
  }

  const normalizedSignal = normalizedResult.signal;
  console.log("\n✅ SIGNAL NORMALIZED");
  console.log(normalizedSignal);

  // ----------------------------------------------------------
  // STEP 2 – VALIDATION
  // ----------------------------------------------------------

  const errors = validateSignal(normalizedSignal);

  if (errors.length > 0) {
    console.log("\n❌ SIGNAL REJECTED");
    console.log("VALIDATION ERRORS:");
    console.log(errors);

    evidence.recordSignalDecision({
      status: "rejected",
      stage: "validation",
      signal: normalizedSignal,
      errors,
      principal,
    });

    return res.status(400).json({
      status: "rejected",
      mode: "TEST",
      stage: "validation",
      errors
    });
  }

  console.log("\n✅ SIGNAL VALIDATION PASSED");

  // ----------------------------------------------------------
  // STEP 3 – RISK / REWARD
  // ----------------------------------------------------------

  const riskReward = calculateRiskReward(normalizedSignal);
  console.log("\n📊 RISK / REWARD");
  console.log(riskReward);

  if (!riskReward.valid) {
    console.log("\n❌ INVALID RISK STRUCTURE");

    evidence.recordSignalDecision({
      status: "rejected",
      stage: "risk_reward",
      signal: normalizedSignal,
      risk_reward: riskReward,
      message: "Invalid risk structure",
      principal,
    });

    return res.status(400).json({
      status: "rejected",
      mode: "TEST",
      stage: "risk_reward",
      message: "Invalid risk structure",
      risk_reward: riskReward
    });
  }

  // ----------------------------------------------------------
  // STEP 4 – MINIMUM SCORE
  // ----------------------------------------------------------

  const minimumScore = 80;

  if (normalizedSignal.score < minimumScore) {
    console.log("\n⏸️ SIGNAL WAITING");
    console.log(`Score ${normalizedSignal.score} < minimum ${minimumScore}`);

    evidence.recordSignalDecision({
      status: "waiting",
      stage: "score_filter",
      signal: normalizedSignal,
      risk_reward: riskReward,
      message: "Signal score is below minimum threshold",
      principal,
    });

    return res.json({
      status: "waiting",
      mode: "TEST",
      stage: "score_filter",
      message: "Signal score is below minimum threshold",
      received_score: normalizedSignal.score,
      minimum_score: minimumScore,
      signal: normalizedSignal,
      risk_reward: riskReward
    });
  }

  // ----------------------------------------------------------
  // STEP 5 – MINIMUM RR
  // ----------------------------------------------------------

  const minimumRR = 1.5;

  if (riskReward.rr1 === null || riskReward.rr1 < minimumRR) {
    console.log("\n❌ SIGNAL REJECTED");
    console.log(`RR1 ${riskReward.rr1} < minimum ${minimumRR}`);

    evidence.recordSignalDecision({
      status: "rejected",
      stage: "risk_reward",
      signal: normalizedSignal,
      risk_reward: riskReward,
      message: "Risk/Reward ratio is below minimum",
      principal,
    });

    return res.status(400).json({
      status: "rejected",
      mode: "TEST",
      stage: "risk_reward",
      message: "Risk/Reward ratio is below minimum",
      rr1: riskReward.rr1,
      minimum_rr: minimumRR,
      signal: normalizedSignal,
      risk_reward: riskReward
    });
  }

  // ----------------------------------------------------------
  // STEP 6 – SIGNAL ANALYZER
  // ----------------------------------------------------------

  const analysisResult = analyzeSignal(normalizedSignal, riskReward);

  if (!analysisResult.success) {
    console.log("\n❌ SIGNAL ANALYSIS FAILED");
    console.log(analysisResult.errors);

    evidence.recordSignalDecision({
      status: "rejected",
      stage: "analysis",
      signal: normalizedSignal,
      risk_reward: riskReward,
      errors: analysisResult.errors,
      principal,
    });

    return res.status(400).json({
      status: "rejected",
      mode: "TEST",
      stage: "analysis",
      errors: analysisResult.errors
    });
  }

  console.log("\n========================================");
  console.log("🧠 SIGNAL ANALYSIS");
  console.log("========================================");
  console.log("Decision:", analysisResult.analysis.decision);
  console.log("Confidence:", analysisResult.analysis.confidence);
  console.log("Risk Level:", analysisResult.analysis.risk.level);
  console.log("Reasons:", analysisResult.analysis.reasons);
  console.log("Warnings:", analysisResult.analysis.warnings);

  // ----------------------------------------------------------
  // STEP 7 – DECISION ENGINE
  // ----------------------------------------------------------

  const decisionResult = makeDecision(analysisResult, normalizedSignal);

  if (!decisionResult.success) {
    console.log("\n❌ DECISION ENGINE FAILED");
    console.log(decisionResult.errors);

    evidence.recordSignalDecision({
      status: "rejected",
      stage: "decision",
      signal: normalizedSignal,
      risk_reward: riskReward,
      analysis: analysisResult.analysis,
      errors: decisionResult.errors,
      principal,
    });

    return res.status(400).json({
      status: "rejected",
      mode: "TEST",
      stage: "decision",
      errors: decisionResult.errors
    });
  }

  console.log("\n========================================");
  console.log("🧠 DECISION ENGINE");
  console.log("========================================");
  console.log("Action:", decisionResult.decision.action);
  console.log("Confidence:", decisionResult.decision.confidence);
  console.log("Risk Level:", decisionResult.decision.riskLevel);
  console.log("Reason Codes:", decisionResult.decision.reasonCodes);

  // ----------------------------------------------------------
  // STEP 8 – SIGNAL ACCEPTED + EVIDENCE
  // ----------------------------------------------------------

  console.log("\n========================================");
  console.log("🟢 SIGNAL ACCEPTED");
  console.log("========================================");
  console.log("Symbol:", normalizedSignal.symbol);
  console.log("Timeframe:", normalizedSignal.timeframe);
  console.log("Signal:", normalizedSignal.signal);
  console.log("Score:", normalizedSignal.score);
  console.log("Entry:", normalizedSignal.entry);
  console.log("SL:", normalizedSignal.stop_loss);
  console.log("TP1:", normalizedSignal.take_profit_1);
  console.log("TP2:", normalizedSignal.take_profit_2);
  console.log("RR1:", riskReward.rr1);

  const evidenceRecord = evidence.recordSignalDecision({
    status: "accepted",
    stage: "accepted",
    signal: normalizedSignal,
    risk_reward: riskReward,
    analysis: analysisResult.analysis,
    decision: decisionResult.decision,
    principal,
  });

  // ----------------------------------------------------------
  // STEP 9 – RESPONSE
  // ----------------------------------------------------------

  return res.json({
    status: "accepted",
    mode: "TEST",
    signal: normalizedSignal,
    risk_reward: riskReward,
    analysis: analysisResult.analysis,
    decision: decisionResult.decision,
    evidence_id: evidenceRecord.evidence_id,
    content_hash: evidenceRecord.content_hash,
    execution: {
      exness: false,
      order_sent: false,
      message: "Signal accepted. Exness execution is disabled in V2.1."
    }
  });
});

// ============================================================
// ERROR HANDLER
// ============================================================

app.use((err, req, res, next) => {
  console.error("\n========================================");
  console.error("❌ SERVER ERROR");
  console.error("========================================");
  console.error(err);

  return res.status(500).json({
    status: "error",
    mode: "TEST",
    message: "Internal server error"
  });
});

// ============================================================
// SERVER START
// ============================================================

app.listen(PORT, () => {
  console.log("");
  console.log("========================================");
  console.log("🚀 BAO AI TRADING V2.1 (Phase 1)");
  console.log("========================================");
  console.log("Server running on port " + PORT);
  console.log("Mode: TEST");
  console.log("Trading mode: PAPER");
  console.log("Exness execution: DISABLED");
  console.log("Evidence logging: ENABLED");
  console.log("AI Analyzer: RULE-BASED");
  console.log("Decision Engine: ENABLED");
  console.log("========================================");
  console.log("");
});
