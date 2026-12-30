# Bảo AI Trading

**Paper-first Trading Signal Processing & Decision System**  
TradingView → Validation → Risk Analysis → Decision Engine → Paper Execution

> **Status:** `TEST / PAPER` mode only.  
> **Live execution:** Disabled.  
> **Broker connection:** None (Exness / MT5 / OKX live adapters are not present).

---

## Overview

Bảo AI Trading is a security-conscious signal processing pipeline designed for:

- Receiving TradingView webhooks
- Normalizing and validating trading signals
- Calculating Risk/Reward
- Applying rule-based analysis and decision logic
- Running **paper-only** simulation (no real capital at risk)

The project consists of two largely independent layers:

| Layer | Language | Purpose |
|-------|----------|--------|
| **Webhook Server** | Node.js + Express | Receive & process TradingView signals |
| **Work200** | Python | Isolated paper trading core, risk controls, backtest |
| **Frontend** | React + Vite + TypeScript | Dashboard (UI) |

---

## Architecture (Current)

```
TradingView Alert
       │
       ▼
┌─────────────────────┐
│  Webhook Auth       │  (x-webhook-secret)
└─────────┬───────────┘
          │
          ▼
┌─────────────────────┐
│ Signal Normalizer   │
└─────────┬───────────┘
          │
          ▼
┌─────────────────────┐
│ Validation          │  Symbol, TF, Score, Entry, SL, TP
└─────────┬───────────┘
          │
          ▼
┌─────────────────────┐
│ Risk / Reward Calc  │  Min RR ≥ 1.5, Score ≥ 80
└─────────┬───────────┘
          │
          ▼
┌─────────────────────┐
│ Signal Analyzer     │  Rule-based confidence & risk level
└─────────┬───────────┘
          │
          ▼
┌─────────────────────┐
│ Decision Engine     │  ACCEPT / REJECT / WAIT
└─────────┬───────────┘
          │
          ▼
     PAPER ONLY
  (Execution Disabled)
```

**Work200** is a separate offline Python package used for paper simulation, equity guard, and backtesting. It does **not** currently connect to the Node.js webhook server.

---

## Quick Start

### 1. Node.js Webhook Server

```bash
cp .env.example .env          # set TRADINGVIEW_SECRET
npm install
node server.js
```

Health check: `GET /`  
Webhook endpoint: `POST /webhook` (header `x-webhook-secret` required)

### 2. Work200 (Paper Core)

```bash
cd work200
python -m pip install -e ".[test]"
python -m pytest -q tests
python -m compileall -q crypto_bot
```

### 3. Frontend

```bash
cd frontend
npm ci
npm run dev
```

---

## Safety Guarantees (Current)

- No live broker adapters
- No automatic order sending to Exness / MT5 / any exchange
- Work200 is strictly offline and SPOT long-only
- Kill switch available in paper risk controls
- CI does not execute any trades

See [SECURITY.md](./SECURITY.md) for the full security policy.

---

## Project Structure

```
bao-ai-trading/
├── server.js                 # Express webhook server
├── core/                     # Signal normalizer, analyzer, decision engine
├── config/                   # Instrument definitions
├── frontend/                 # React dashboard
├── work200/                  # Python paper trading core (isolated)
│   ├── crypto_bot/           # Risk, PaperBroker, EquityGuard, Backtest
│   ├── profiles/             # Strategy profiles (reference only)
│   ├── tests/                # Pytest suite
│   └── evidence/             # Verification records
└── .github/workflows/        # CI pipelines
```

---

## Roadmap (High Level)

1. Unify Node.js signal pipeline with Work200 paper engine
2. Add proper Evidence / Audit trail
3. Integrate into **BaoXtra** multi-agent ecosystem
4. Introduce Founder approval gates for any future live path
5. Harden authentication (beyond shared webhook secret)

---

## License & Ownership

Private repository under **baodev-toolai**.  
All rights reserved. Not open for public contribution without explicit permission.
