# Security Policy — Bảo AI Trading

**Last updated:** 2026-12-30  
**Scope:** This repository (`baodev-toolai/bao-ai-trading`)

---

## 1. Current Operating Mode

| Mode | Status |
|------|--------|
| Live trading | **Disabled** |
| Broker connectivity | **None** |
| Automatic order execution | **None** |
| Paper / simulation | Enabled (Work200 + webhook TEST mode) |

This project is intentionally designed as a **paper-first** system. Any future live capability must go through a formal review and approval process.

---

## 2. Security Principles

1. **Fail closed** — If authentication, risk limits, or data integrity cannot be verified, the system rejects the action.
2. **No live authority by default** — Code paths that could send real orders must remain disabled or gated behind explicit Founder approval.
3. **Least privilege** — Agents and services must not hold approval or kill-switch rights.
4. **Auditability** — Significant decisions should be recorded in a durable, preferably signed, evidence trail (planned integration with BaoXtra Evidence Store).
5. **Human-in-the-loop** — High-risk actions require human confirmation.

---

## 3. Authentication & Secrets

### Current

- Webhook endpoint is protected by a shared secret (`TRADINGVIEW_SECRET` via header `x-webhook-secret`).
- No user session, RBAC, or step-up authentication exists yet in the Node.js layer.

### Required Practices

- Never commit real secrets, API keys, or private keys.
- Use environment variables or a secrets manager.
- Rotate the webhook secret periodically.
- Treat any credential that could authorize real trading as highly sensitive.

### Planned (BaoXtra integration)

- Session-based authentication
- Role-based access control (FOUNDER / DELEGATE / AGENT / SERVICE)
- Step-up authentication (TOTP / WebAuthn) for high-risk actions
- Founder-only kill switch and gate approvals

---

## 4. Risk Controls (Work200)

The Python paper core implements:

- Maximum order notional
- Maximum position notional
- Maximum daily loss → activates kill switch
- Equity drawdown guard
- Reduce-only enforcement for SELL on SPOT
- Rejection of short selling on physical SPOT

**Known limitations:**

- Daily PnL does not yet roll over by calendar day
- EquityGuard is not fully wired into the chronological backtest engine
- Kill switch reset currently requires human review (by design)

---

## 5. What Is Explicitly Out of Scope (for now)

- Live Exness / MT5 / OKX order placement
- Automatic recovery of partially executed live orders
- Holding private keys or funded account credentials in this repository
- Using CFD reference profiles (`exness_xauusd_...`) with the SPOT backtester

---

## 6. Reporting a Vulnerability

If you discover a security issue:

1. **Do not** open a public issue.
2. Contact the repository owner / Founder privately.
3. Provide sufficient detail to reproduce the issue.
4. Allow reasonable time for investigation before any disclosure.

We will acknowledge receipt and provide a status update as soon as practical.

---

## 7. Supported Versions

| Component | Supported |
|-----------|-----------|
| Current `main` branch (paper mode) | Yes |
| Any experimental live branch | Review required |
| Historical paper archives | Best-effort |

---

## 8. Relationship to BaoXtra

This repository is intended to become a product module under the **BaoXtra** ecosystem. Future authentication, evidence logging, approval gates, and multi-agent orchestration will follow BaoXtra Core security standards (Ed25519 evidence chain, Founder-controlled gates, Verifier separation).

Until that integration is complete, treat this project as an isolated paper-trading research system.
