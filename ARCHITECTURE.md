# Bao AI Trading — Architecture V3

Maps to the product diagrams: **10 Checklist Autotrading FX** + **AI Harness system diagram**.

## Operating principles

- **Paper-first** — no live broker orders in this branch
- **Fail-closed** — missing data / failed risk → reject
- **Auditable** — decisions logged via Audit module
- **Human-in-the-loop** for live (future) and kill switch

## Pipeline (Stage 1–4 checklist)

```
Signal / Prompt
    → Normalize (core/signal-normalizer)
    → AI Harness
         Planner → Context → Agents → Risk Engine → Decision → Execution (PAPER)
    → Audit + Memory
```

### Stage 1 — Planning & Research
- Instrument registry: `config/instruments.js`
- Context Manager builds market + account + user snapshot

### Stage 2 — Development
- Rule-based Signal Analyzer + Decision Engine (legacy `core/`)
- New modular Harness under `src/harness/`

### Stage 3 — Validation
- Risk Engine: RR, score, position size, max positions, daily loss
- Demo/paper path only

### Stage 4 — Deploy & Monitor
- `server.v3.js` + `/api/*`
- Audit trail: `GET /api/audit`
- Session metrics + kill switch: `POST /api/session/:id/kill`

## Module map (diagram 2)

| Diagram block | Code |
|---------------|------|
| AI Harness | `src/harness/*` |
| Planner | `src/harness/planner.js` |
| State Manager | `src/harness/state-manager.js` |
| Context Manager | `src/harness/context-manager.js` |
| Tool Manager (MCP-style) | `src/harness/tool-manager.js` |
| Agent Controller | `src/harness/agent-controller.js` |
| Memory | `src/harness/memory.js` |
| Validation / Permission / Audit | `validation.js` `permission.js` `audit.js` |
| LLM | `src/llm/llm-client.js` (optional; rules fallback) |
| Risk Engine | `src/risk/risk-engine.js` |
| Execution Engine | `src/execution/execution-engine.js` |
| Broker adapters | `src/brokers/` (PAPER ready; MT5/OKX stubs) |
| Market instruments | `config/instruments.js` |
| Work200 Python paper core | `work200/` (isolated research) |
| Frontend UI | `frontend/` (mock → wire to `/api`) |

## API quick reference

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/health` | Health + LLM status |
| POST | `/api/signal` | Full harness pipeline |
| POST | `/webhook` | TradingView (secret header) |
| POST | `/api/risk/evaluate` | Risk only |
| GET | `/api/session/:id` | Session state |
| POST | `/api/session/:id/kill` | Kill switch |
| GET | `/api/paper/:id` | Paper account |
| GET | `/api/audit` | Audit log |
| GET | `/api/brokers` | Adapter list |
| GET | `/api/llm/status` | LLM config |
| POST | `/api/llm/reason` | Optional LLM reason |

## Env

```bash
PORT=3000
TRADINGVIEW_SECRET=your-secret
TRADING_MODE=PAPER
USE_HARNESS=true
LLM_PROVIDER=none          # or openai
OPENAI_API_KEY=            # optional
LLM_MODEL=gpt-4o-mini
CORS_ORIGIN=*
```

## Run

```bash
npm install
cp .env.example .env   # create secrets locally — never commit
npm start              # server.v3.js
node test/harness-smoke.js
```

## Roadmap vs diagram (remaining)

1. ~~AI Harness + Risk + Paper Execution~~ (this branch)
2. LLM optional enhancement — done scaffold; needs key for live LLM
3. Bridge Node harness ↔ work200 Python paper E2E
4. Real broker adapters (read-only then paper) under review
5. Frontend wired to `/api` (replace mock metrics)
6. DB persistence, monitoring metrics, multi-account

**Live trading remains disabled by design.**
