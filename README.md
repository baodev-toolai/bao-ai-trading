# Bao AI Trading V3

**AI Harness · Risk Engine · Paper Execution** for multi-asset signals (FX, metals, indices, crypto).

Paper-first. No live broker orders in this repository.

## Quick start

```bash
git clone https://github.com/baodev-toolai/bao-ai-trading.git
cd bao-ai-trading
npm install

# create local env (do not commit secrets)
cp .env.example .env
# set TRADINGVIEW_SECRET=...

npm start
# → http://localhost:3000
# → GET  /api/health
# → POST /api/signal
# → POST /webhook  (header x-webhook-secret)

node test/harness-smoke.js
```

## Architecture

See **[ARCHITECTURE.md](./ARCHITECTURE.md)** for full mapping to the product diagrams.

```
TradingView / Manual / API
        ↓
  Normalize + Validate
        ↓
  AI Harness (Planner → Context → Agents → Risk → Decision)
        ↓
  Paper Execution Engine
        ↓
  Audit + Session metrics
```

## Status by checklist stage

| Stage | Focus | Status |
|-------|--------|--------|
| 1 Planning & Research | Instruments, context | Done |
| 2 Development | Harness modules, bots | Done (rule + optional LLM) |
| 3 Validation | Risk, paper demo | Done (paper) |
| 4 Deploy & Monitor | API, audit, kill switch | Done (scaffold) |

## Frontend

React UI under `frontend/` (Vite). Currently demo/mock data with clear REVIEW_ONLY banners. API client scaffold: `frontend/src/api/client.ts`.

```bash
cd frontend && npm install && npm run dev
```

## Work200

Isolated Python paper/backtest core — see `work200/README.md`. Not wired to live brokers.

## Security

See [SECURITY.md](./SECURITY.md). Live trading disabled. Fail-closed risk. No secrets in git.

## License

ISC
