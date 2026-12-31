/**
 * LLM Client — Abstract provider layer
 * Supports OpenAI-compatible / Anthropic-style adapters.
 * Default: rule-based fallback (no API key required).
 *
 * Env:
 *   LLM_PROVIDER=openai|anthropic|none
 *   OPENAI_API_KEY=
 *   ANTHROPIC_API_KEY=
 *   LLM_MODEL=
 */

const PROVIDER = (process.env.LLM_PROVIDER || "none").toLowerCase();

async function reasonWithRules(context, task = "analyze") {
  // Deterministic fallback when no LLM configured
  const signal = context.signal;
  if (!signal) {
    return {
      provider: "rules",
      task,
      summary: "No signal in context",
      bias: "NEUTRAL",
      confidence: 0,
      suggestions: []
    };
  }
  const score = Number(signal.score || 0);
  const side = signal.side || signal.signal;
  return {
    provider: "rules",
    task,
    summary: `Rule-based analysis for ${signal.symbol} ${side} score=${score}`,
    bias: score >= 60 ? (side === "BUY" ? "LONG" : "SHORT") : "NEUTRAL",
    confidence: Math.min(90, score),
    suggestions: [
      score >= 80 ? "Strong score — consider entry if RR ok" : "Moderate/weak score — wait for confirmation",
      "Always verify risk/reward and account limits before execution"
    ],
    raw: null
  };
}

async function reasonWithOpenAI(context, task, options = {}) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return reasonWithRules(context, task);

  const model = options.model || process.env.LLM_MODEL || "gpt-4o-mini";
  const system = `You are a trading analysis assistant. Respond in JSON with keys: summary, bias (LONG|SHORT|NEUTRAL), confidence (0-100), suggestions (string array). Never recommend live trading without risk controls. Mode is PAPER-first.`;
  const user = JSON.stringify({
    task,
    symbol: context.signal?.symbol,
    side: context.signal?.side,
    score: context.signal?.score,
    entry: context.signal?.entry,
    stopLoss: context.signal?.stopLoss,
    takeProfit1: context.signal?.takeProfit1,
    account: context.account,
    market: context.market
  });

  try {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user }
        ],
        temperature: 0.2,
        response_format: { type: "json_object" }
      })
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`OpenAI ${res.status}: ${text.slice(0, 200)}`);
    }
    const data = await res.json();
    const content = data.choices?.[0]?.message?.content || "{}";
    const parsed = JSON.parse(content);
    return {
      provider: "openai",
      model,
      task,
      summary: parsed.summary || "",
      bias: parsed.bias || "NEUTRAL",
      confidence: Number(parsed.confidence) || 0,
      suggestions: parsed.suggestions || [],
      raw: parsed
    };
  } catch (err) {
    return {
      ...(await reasonWithRules(context, task)),
      provider: "rules_fallback",
      error: err.message
    };
  }
}

async function reason(context, task = "analyze", options = {}) {
  if (PROVIDER === "openai") {
    return reasonWithOpenAI(context, task, options);
  }
  // anthropic stub → rules for now
  return reasonWithRules(context, task);
}

function getLlmStatus() {
  return {
    provider: PROVIDER,
    configured:
      PROVIDER === "openai"
        ? !!process.env.OPENAI_API_KEY
        : PROVIDER === "anthropic"
          ? !!process.env.ANTHROPIC_API_KEY
          : false,
    model: process.env.LLM_MODEL || null,
    mode: "optional_enhancement"
  };
}

module.exports = {
  reason,
  reasonWithRules,
  getLlmStatus
};
