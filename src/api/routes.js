/**
 * REST API routes for AI Harness, Risk, Paper, Audit, LLM status
 */

const express = require("express");
const harness = require("../harness");
const { evaluateRisk } = require("../risk/risk-engine");
const { getPaperAccount, listPaperFills } = require("../execution/execution-engine");
const { getAdapter, listAdapters, getStubInfo, STUBS } = require("../brokers");
const { getLlmStatus, reason } = require("../llm/llm-client");
const { normalizeSignal } = require("../../core/signal-normalizer");
const { setKillSwitch } = require("../harness/state-manager");

function createApiRouter() {
  const router = express.Router();

  // Health
  router.get("/health", (req, res) => {
    res.json({
      status: "ok",
      service: "Bao AI Trading",
      version: "V3-Harness",
      mode: process.env.TRADING_MODE || "PAPER",
      harness: true,
      llm: getLlmStatus()
    });
  });

  // Process signal through full Harness pipeline
  router.post("/signal", async (req, res) => {
    try {
      const normalized = normalizeSignal(req.body);
      if (!normalized.success) {
        return res.status(400).json({
          status: "rejected",
          stage: "normalization",
          errors: normalized.errors
        });
      }

      const result = await harness.processSignal(normalized.signal, {
        sessionId: req.headers["x-session-id"] || "default",
        mode: process.env.TRADING_MODE || "PAPER",
        role: req.headers["x-role"] || "OPERATOR",
        userConfig: req.body.userConfig || {},
        account: req.body.account || undefined
      });

      const code = result.status === "rejected" ? 400 : 200;
      return res.status(code).json(result);
    } catch (err) {
      console.error(err);
      return res.status(500).json({ status: "error", message: err.message });
    }
  });

  // Risk only
  router.post("/risk/evaluate", (req, res) => {
    try {
      const result = evaluateRisk({
        signal: req.body.signal || req.body,
        account: req.body.account || {},
        userConfig: req.body.userConfig || {},
        mode: process.env.TRADING_MODE || "PAPER"
      });
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Session state
  router.get("/session/:id?", (req, res) => {
    const id = req.params.id || "default";
    const session = harness.getSession(id);
    if (!session) return res.status(404).json({ error: "Session not found" });
    res.json(session);
  });

  // Kill switch (Founder-style — still paper)
  router.post("/session/:id/kill", (req, res) => {
    const id = req.params.id || "default";
    const active = req.body.active !== false;
    const session = setKillSwitch(id, active);
    harness.audit({
      type: "KILL_SWITCH_TOGGLE",
      sessionId: id,
      message: `Kill switch ${active ? "ON" : "OFF"}`,
      level: "warn"
    });
    res.json({ sessionId: id, killSwitch: active, session });
  });

  // Paper account
  router.get("/paper/:sessionId?", (req, res) => {
    const id = req.params.sessionId || "default";
    const acc = getPaperAccount(id);
    res.json(acc || { sessionId: id, message: "No paper activity yet" });
  });

  router.get("/paper/:sessionId/fills", (req, res) => {
    const id = req.params.sessionId || "default";
    res.json({ fills: listPaperFills(id, Number(req.query.limit) || 50) });
  });

  // Brokers
  router.get("/brokers", (req, res) => {
    res.json({
      active: listAdapters(),
      stubs: STUBS.map(getStubInfo)
    });
  });

  router.get("/brokers/:name/status", (req, res) => {
    const adapter = getAdapter(req.params.name);
    if (!adapter) {
      return res.json(getStubInfo(req.params.name.toUpperCase()));
    }
    res.json(adapter.getStatus(req.query.sessionId || "default"));
  });

  // Tools
  router.get("/tools", (req, res) => {
    res.json({ tools: harness.listTools(req.query.category || null) });
  });

  router.post("/tools/:name", async (req, res) => {
    const result = await harness.callTool(req.params.name, req.body || {}, {
      permissionGranted: true
    });
    res.status(result.success ? 200 : 400).json(result);
  });

  // Audit
  router.get("/audit", (req, res) => {
    res.json({
      entries: harness.getAuditLog({
        type: req.query.type,
        sessionId: req.query.sessionId,
        limit: Number(req.query.limit) || 100
      })
    });
  });

  // LLM status + optional reason
  router.get("/llm/status", (req, res) => {
    res.json(getLlmStatus());
  });

  router.post("/llm/reason", async (req, res) => {
    try {
      const context = req.body.context || req.body;
      const result = await reason(context, req.body.task || "analyze");
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  return router;
}

module.exports = { createApiRouter };
