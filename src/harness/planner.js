/**
 * AI Harness — Planner
 * Lập kế hoạch nhiệm vụ từ prompt / tín hiệu / cấu hình người dùng.
 * Không thực thi lệnh; chỉ sinh plan có cấu trúc.
 */

function createPlanId() {
  return `plan-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function createPlan(input = {}) {
  const {
    prompt,
    signal,
    userConfig = {},
    marketContext = {},
    mode = "PAPER"
  } = input;

  const planId = createPlanId();
  const tasks = [];

  tasks.push({
    id: `${planId}-ctx`,
    type: "ENRICH_CONTEXT",
    priority: 1,
    description: "Load market data, user watchlist, account state",
    status: "PENDING"
  });

  tasks.push({
    id: `${planId}-analyze`,
    type: "ANALYZE",
    priority: 2,
    description: signal
      ? `Analyze signal ${signal.symbol} ${signal.side || signal.signal}`
      : "Analyze market from prompt",
    dependsOn: [`${planId}-ctx`],
    status: "PENDING"
  });

  tasks.push({
    id: `${planId}-risk`,
    type: "RISK_CHECK",
    priority: 3,
    description: "Position sizing + risk rules + account limits",
    dependsOn: [`${planId}-analyze`],
    status: "PENDING"
  });

  tasks.push({
    id: `${planId}-decide`,
    type: "DECIDE",
    priority: 4,
    description: "Produce BUY / SELL / WAIT / REJECT",
    dependsOn: [`${planId}-risk`],
    status: "PENDING"
  });

  tasks.push({
    id: `${planId}-exec`,
    type: "EXECUTE",
    priority: 5,
    description: mode === "PAPER" ? "Paper order only" : "Live order (gated)",
    dependsOn: [`${planId}-decide`],
    status: "PENDING",
    gated: true
  });

  return {
    planId,
    createdAt: new Date().toISOString(),
    mode,
    prompt: prompt || null,
    signal: signal || null,
    userConfigSnapshot: {
      riskPercent: userConfig.riskPercent ?? 1,
      maxPositions: userConfig.maxPositions ?? 3,
      watchlist: userConfig.watchlist || []
    },
    marketContextSummary: {
      symbols: marketContext.symbols || [],
      timeframe: marketContext.timeframe || null
    },
    tasks,
    status: "CREATED"
  };
}

function updateTaskStatus(plan, taskId, status, result = null) {
  const task = plan.tasks.find((t) => t.id === taskId);
  if (!task) return plan;
  task.status = status;
  if (result !== null) task.result = result;
  task.updatedAt = new Date().toISOString();
  return plan;
}

function isPlanComplete(plan) {
  return plan.tasks.every((t) =>
    ["DONE", "SKIPPED", "FAILED", "REJECTED"].includes(t.status)
  );
}

module.exports = {
  createPlan,
  updateTaskStatus,
  isPlanComplete
};
