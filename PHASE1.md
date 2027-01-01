# Phase 1 – Auth + Evidence Logging (updated)

**Branch:** `feature/phase1-auth-evidence`

## What was added

### Auth
- `auth/roles.js` – FOUNDER / DELEGATE / AGENT / SERVICE / SYSTEM + permissions
- `auth/index.js` – principal helpers

### Evidence
- `evidence/writer.js` – JSONL append-only writer
- `content_hash` via:
  1. Preferred: npm package `canonicalize` (RFC 8785)
  2. Fallback: hardened internal `canonicalJsonInternal`
     - Recursive key sort
     - Reject NaN / Infinity
     - Normalize `-0` → `0`
     - Drop `undefined` object properties
- `evidence/verify_hash.js` – offline hash verifier
- Runtime files: `evidence/runtime/signals-YYYY-MM-DD.jsonl`

### Integration
- `server.js` V2.1 records evidence on every decision path
- Accept response includes `evidence_id` + `content_hash`

### Dependencies
- `uuid`
- `canonicalize` ^2.0.0 (RFC 8785)

## Install & run

```bash
npm install
# set TRADINGVIEW_SECRET in .env
node server.js
```

Verify evidence later:

```bash
node evidence/verify_hash.js evidence/runtime/signals-YYYY-MM-DD.jsonl
```

## Safety
- Still TEST / PAPER only
- No live execution
- Hash is JCS-oriented; full Ed25519 chain comes with BaoXtra Core integration
