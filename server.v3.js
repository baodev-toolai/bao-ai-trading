/**
 * Bao AI Trading V3 — Server
 * Keeps legacy /webhook for TradingView compatibility
 * Adds /api/* Harness pipeline
 */

require("dotenv").config();

const express = require("express");
const path = require("path");

const { normalizeSignal } = require("./core/signal-normalizer");
const { analyzeSignal } = require("./core/signal-analyzer");
const { makeDecision } = require("./core/decision-engine");
const { createApiRouter } = require("./src/api/routes");
const harness = require("./src/harness");

const app = express();
const PORT = process.env.PORT || 3000;
const WEBHOOK_SECRET = process.env.TRADINGVIEW_SECRET;
const USE_HARNESS = process.env.USE_HARNESS !== "false";

app.use(express.json({ limit: "1mb" }));

// CORS for local frontend
app.use((req, res, next) => {
  res.header("Access-Control-Allow-Origin", process.env.CORS_ORIGIN || "*");
  res.header("Access-Control-Allow-Headers", "Content-Type, x-webhook-secret, x-session-id, x-role");
  res.header("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

// Static frontend build (optional)
const frontendDist = path.join(__dirname, "frontend", "dist");
app.use(express.static(frontendDist));

// API V3
app.use("/api", createApiRouter());

// Legacy health
app.get("/", (req, res) => {
  res.json({
    status: "ok",
    service: "Bao AI Trading",
    version: "V3",
    mode: process.env.TRADING_MODE || "PAPER",
    harness: USE_HARNESS,
    message: "Bao AI Trading V3 is running",
    endpoints: {
      health: "GET /api/health",
      signal: "POST /api/signal",
      webhook: "POST /webhook",
      audit: "GET /api/audit",
      paper: "GET /api/paper",
      brokers: "GET /api/brokers",
      llm: "GET /api/llm/status"
    }
  });
});

// ---- Risk/RR helpers (legacy path) ----
function calculateRiskReward(signal) {
  const direction = signal.signal || signal.side;
  const entry = signal.entry;
  const stop_loss = signal.stop_loss ?? signal.stopLoss;
  const take_profit_1 = signal.take_profit_1 ?? signal.takeProfit1;
  const take_profit_2 = signal.take_profit_2 ?? signal.takeProfit2;
  let risk, reward1, reward2 = null;
  if (direction === "BUY") {
    risk = entry - stop_loss;
    reward1 = take_profit_1 - entry;
    if (typeof take_profit_2 === "number") reward2 = take_profit_2 - entry;
  } else {
    risk = stop_loss - entry;
    reward1 = entry - take_profit_1;
    if (typeof take_profit_2 === "number") reward2 = entry - take_profit_2;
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
}

// ---- Legacy webhook (TradingView) ----
app.post("/webhook", async (req, res) => {
  const incomingSecret = req.headers["x-webhook-secret"];
  if (!incomingSecret || incomingSecret !== WEBHOOK_SECRET) {
    return res.status(401).json({ status: "unauthorized", message: "Invalid webhook secret" });
  }

  console.log("\n========================================");
  console.log("WEBHOOK RECEIVED");
  console.log("========================================");
  console.log(req.body);

  // Prefer Harness pipeline
  if (USE_HARNESS) {
    try {
      const normalized = normalizeSignal(req.body);
      if (!normalized.success) {
        return res.status(400).json({
          status: "rejected",
          mode: "PAPER",
          stage: "normalization",
          errors: normalized.errors
        });
      }

      const result = await harness.processSignal(normalized.signal, {
        sessionId: req.headers["x-session-id"] || "tv-webhook",
        mode: "PAPER",
        role: "OPERATOR",
        source: "tradingview"
      });

      return res.status(result.status === "rejected" ? 400 : 200).json({
        ...result,
        pipeline: "harness-v3"
      });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ status: "error", message: err.message });
    }
  }

  // Fallback: original V2 pipeline
  const normalizedResult = normalizeSignal(req.body);
  if (!normalizedResult.success) {
    return res.status(400).json({
      status: "rejected",
      mode: "TEST",
      stage: "normalization",
      errors: normalizedResult.errors
    });
  }

  const normalizedSignal = normalizedResult.signal;
  const riskReward = calculateRiskReward(normalizedSignal);
  if (!riskReward.valid) {
    return res.status(400).json({
      status: "rejected",
      mode: "TEST",
      stage: "risk_reward",
      risk_reward: riskReward
    });
  }

  if (normalizedSignal.score < 80) {
    return res.json({
      status: "waiting",
      mode: "TEST",
      stage: "score_filter",
      signal: normalizedSignal,
      risk_reward: riskReward
    });
  }

  if (riskReward.rr1 === null || riskReward.rr1 < 1.5) {
    return res.status(400).json({
      status: "rejected",
      mode: "TEST",
      stage: "risk_reward",
      rr1: riskReward.rr1
    });
  }

  const analysisResult = analyzeSignal(normalizedSignal, riskReward);
  if (!analysisResult.success) {
    return res.status(400).json({ status: "rejected", stage: "analysis", errors: analysisResult.errors });
  }

  const decisionResult = makeDecision(analysisResult, normalizedSignal);
  if (!decisionResult.success) {
    return res.status(400).json({ status: "rejected", stage: "decision", errors: decisionResult.errors });
  }

  return res.json({
    status: "accepted",
    mode: "TEST",
    pipeline: "legacy-v2",
    signal: normalizedSignal,
    risk_reward: riskReward,
    analysis: analysisResult.analysis,
    decision: decisionResult.decision,
    execution: { exness: false, order_sent: false, message: "Legacy path — use USE_HARNESS=true" }
  });
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ status: "error", message: "Internal server error" });
});

app.listen(PORT, () => {
  console.log("");
  console.log("========================================");
  console.log("BAO AI TRADING V3 — HARNESS");
  console.log("========================================");
  console.log("Port:", PORT);
  console.log("Mode:", process.env.TRADING_MODE || "PAPER");
  console.log("Harness:", USE_HARNESS);
  console.log("Live execution: DISABLED");
  console.log("API: /api/health /api/signal /api/audit /api/paper");
  console.log("========================================");
  console.log("");
});
