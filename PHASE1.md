# Phase 1 – Auth + Evidence Logging

**Date:** 2026-12-31  
**Branch:** `feature/phase1-auth-evidence`

## What was added

### 1. Auth (lightweight)

- `auth/roles.js` – Role & Permission definitions (FOUNDER, DELEGATE, AGENT, SERVICE, SYSTEM)
- `auth/index.js` – Principal helpers + process principal bootstrap

Aligned with BaoXtra Core principles:
- Only FOUNDER can enable future live path or use kill switch
- Agents cannot approve high-risk actions

### 2. Evidence Writer

- `evidence/writer.js` – Append-only JSONL logger
- Records every significant signal decision (accepted / rejected / waiting)
- Each record contains:
  - `evidence_id` (UUID)
  - `content_hash` (sha256 of canonical body)
  - signal, risk_reward, analysis, decision, principal, timestamp
- Files stored under `evidence/runtime/signals-YYYY-MM-DD.jsonl`

### 3. Integration points (planned in server.js)

Evidence is written at:
- Signal accepted
- Signal rejected (validation / RR / analysis / decision)
- Signal waiting (score filter)

### Usage example

```js
const { EvidenceWriter } = require("./evidence");
const { getProcessPrincipal } = require("./auth");

const writer = new EvidenceWriter();
const principal = getProcessPrincipal();

writer.recordSignalDecision({
  status: "accepted",
  signal: normalizedSignal,
  risk_reward: riskReward,
  analysis: analysisResult.analysis,
  decision: decisionResult.decision,
  principal,
});
```

## Next steps (Phase 1.1 / Phase 2)

1. Wire EvidenceWriter into all response paths inside `server.js`
2. Add simple unit tests for auth + evidence
3. Later: replace content_hash with full BaoXtra Ed25519 signed envelope
4. Connect to Work200 paper engine

## Safety

- Still PAPER / TEST mode only
- No live execution paths added
- Evidence is local JSONL (not yet chained or signed)
