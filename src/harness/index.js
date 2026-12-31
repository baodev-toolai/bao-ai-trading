/**
 * AI Harness — Orchestrator
 * Orchestrate · Control · Manage · Secure
 */

const { createPlan, updateTaskStatus, isPlanComplete } = require("./planner");
const { createSession, getSession, updateSession } = require("./state-manager");
const { buildContext } = require("./context-manager");
const { callTool, listTools } = require("./tool-manager");
const { runAllAgents } = require("./agent-controller");
const { remember, recall } = require("./memory");
const { validatePlan, validateSignalStructure, validateDecision } = require("./validation");
const { can } = require("./permission");
const { audit, getAuditLog } = require("./audit");
const { evaluateRisk } = require("../risk/risk-engine");
const { executePaper } = require("../execution/execution-engine");

const DEFAULT_SESSION = "default";

async function processSignal(rawInput = {}, options = {}) {
  const sessionId = options.sessionId || DEFAULT_SESSION;
  const mode = options.mode || "PAPER";
  const role = options.role || "OPERATOR";

  let session = getSession(sessionId);
  if (!session) {
    session = createSession(sessionId, { mode, userId: options.userId || "default" });
  }

  if (session.flags?.killSwitch) {
    audit({ type: "KILL_SWITCH", level: "warn", sessionId, message: "Kill switch active — rejecting" });
    return {
      status: "rejected",
      stage: "kill_switch",
      message: "Kill switch is active"
    };
  }

  const signal = rawInput.signal || rawInput;
  const userConfig = options.userConfig || {};
  const account = options.account || {
    equity: 10000,
    balance: 10000,
    openPositions: 0,
    dailyPnl: 0,
    broker: "PAPER"
  };

  const sigCheck = validateSignalStructure(signal);
  if (!sigCheck.valid) {
    audit({ type: "VALIDATION_FAIL", level: "warn", sessionId, message: sigCheck.errors.join("; ") });
    const m = session.metrics || {};
    updateSession(sessionId, {
      metrics: {
        ...m,
        signalsReceived: (m.signalsReceived || 0) + 1,
        signalsRejected: (m.signalsRejected || 0) + 1
      }
    });
    return { status: "rejected", stage: "validation", errors: sigCheck.errors };
  }

  const plan = createPlan({ signal, userConfig, mode });
  const planCheck = validatePlan(plan);
  if (!planCheck.valid) {
    return { status: "rejected", stage: "planning", errors: planCheck.errors };
  }

  audit({ type: "PLAN_CREATED", sessionId, planId: plan.planId, message: `Plan ${plan.planId}` });
  remember(sessionId, { type: "plan", planId: plan.planId });

  const history = recall(sessionId, 20);
  const context = buildContext({ signal, userConfig, account, history });
  updateTaskStatus(plan, `${plan.planId}-ctx`, "DONE", { contextKeys: Object.keys(context) });

  let agentResult = runAllAgents(context, null);
  updateTaskStatus(plan, `${plan.planId}-analyze`, "DONE", agentResult);

  const riskResult = evaluateRisk({
    signal,
    context,
    account,
    userConfig,
    mode
  });
  updateTaskStatus(plan, `${plan.planId}-risk`, riskResult.approved ? "DONE" : "REJECTED", riskResult);

  agentResult = runAllAgents(context, riskResult);

  let action = "WAIT";
  let confidence = agentResult.averageConfidence;
  const reasonCodes = [];

  if (!riskResult.approved) {
    action = "REJECT";
    reasonCodes.push("RISK_REJECTED");
  } else if (agentResult.consensus === "REJECT") {
    action = "REJECT";
    reasonCodes.push("AGENT_REJECT");
  } else if (agentResult.consensus === "LONG" && (signal.side === "BUY" || signal.signal === "BUY")) {
    action = "BUY";
    reasonCodes.push("CONSENSUS_LONG");
  } else if (agentResult.consensus === "SHORT" && (signal.side === "SELL" || signal.signal === "SELL")) {
    action = "SELL";
    reasonCodes.push("CONSENSUS_SHORT");
  } else {
    action = "WAIT";
    reasonCodes.push("NO_CONSENSUS");
  }

  const decision = {
    action,
    confidence,
    reasonCodes,
    riskLevel: riskResult.riskLevel || "UNKNOWN",
    rr1: riskResult.rr1,
    positionSize: riskResult.positionSize,
    agents: agentResult,
    mode,
    executionAllowed:
      mode === "PAPER" &&
      (action === "BUY" || action === "SELL") &&
      can(role, "paper_execute", mode)
  };

  const decCheck = validateDecision(decision);
  if (!decCheck.valid) {
    return { status: "rejected", stage: "decision", errors: decCheck.errors };
  }

  updateTaskStatus(plan, `${plan.planId}-decide`, "DONE", decision);
  remember(sessionId, { type: "decision", action, planId: plan.planId });
  audit({
    type: "DECISION",
    sessionId,
    planId: plan.planId,
    message: `${action} conf=${confidence}`,
    decision
  });

  let execution = { executed: false, message: "Not executed" };
  const m = getSession(sessionId)?.metrics || session.metrics || {};

  if (decision.executionAllowed) {
    try {
      execution = executePaper({
        signal,
        decision,
        riskResult,
        account,
        sessionId
      });
      updateTaskStatus(plan, `${plan.planId}-exec`, execution.success ? "DONE" : "FAILED", execution);
      updateSession(sessionId, {
        metrics: {
          ...m,
          signalsReceived: (m.signalsReceived || 0) + 1,
          signalsAccepted: (m.signalsAccepted || 0) + 1,
          paperFills: execution.success ? (m.paperFills || 0) + 1 : m.paperFills || 0
        },
        lastDecision: decision,
        activePlanId: plan.planId
      });
    } catch (err) {
      execution = { success: false, error: err.message };
      updateTaskStatus(plan, `${plan.planId}-exec`, "FAILED", execution);
    }
  } else {
    updateTaskStatus(plan, `${plan.planId}-exec`, "SKIPPED", { reason: "Not allowed or WAIT/REJECT" });
    updateSession(sessionId, {
      metrics: {
        ...m,
        signalsReceived: (m.signalsReceived || 0) + 1,
        signalsAccepted:
          action === "BUY" || action === "SELL"
            ? (m.signalsAccepted || 0) + 1
            : m.signalsAccepted || 0,
        signalsRejected:
          action === "REJECT" ? (m.signalsRejected || 0) + 1 : m.signalsRejected || 0
      },
      lastDecision: decision,
      activePlanId: plan.planId
    });
  }

  return {
    status: action === "REJECT" ? "rejected" : action === "WAIT" ? "waiting" : "accepted",
    mode,
    planId: plan.planId,
    planComplete: isPlanComplete(plan),
    context: {
      symbol: signal.symbol,
      side: signal.side || signal.signal,
      timeframe: signal.timeframe
    },
    agents: agentResult,
    risk: riskResult,
    decision,
    execution,
    auditHint: "GET /api/audit for full trail"
  };
}

module.exports = {
  processSignal,
  createSession,
  getSession,
  updateSession,
  listTools,
  callTool,
  audit,
  getAuditLog,
  buildContext,
  runAllAgents
};
