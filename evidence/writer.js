/**
 * Evidence Writer – Phase 1 (JCS-oriented)
 *
 * Append-only JSONL evidence log.
 * content_hash aims for RFC 8785 compatibility:
 *   - Prefer external `canonicalize` package when available
 *   - Fallback to hardened internal canonicalJson
 *
 * Hash excludes: evidence_id, content_hash (and later signature)
 */

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { v4: uuidv4 } = require("uuid");

// Optional RFC 8785 implementation
let canonicalizeLib = null;
try {
  canonicalizeLib = require("canonicalize");
} catch (_) {
  // fallback will be used
}

const DEFAULT_DIR = path.join(process.cwd(), "evidence", "runtime");

function ensureDir(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

/**
 * Hardened internal canonical JSON (JCS-oriented fallback).
 * - Recursive key sort
 * - No whitespace
 * - Reject NaN / Infinity
 * - Normalize -0 → 0
 * - Drop undefined object properties
 * - Arrays preserve order
 */
function canonicalJsonInternal(value) {
  if (value === null) return "null";

  const t = typeof value;

  if (t === "boolean") {
    return value ? "true" : "false";
  }

  if (t === "number") {
    if (!Number.isFinite(value)) {
      throw new Error("JCS: NaN and Infinity are not allowed");
    }
    // Normalize -0 to 0 (ECMAScript / JCS behavior)
    const n = Object.is(value, -0) ? 0 : value;
    // JSON.stringify already follows ES Number.toString for finite numbers
    return JSON.stringify(n);
  }

  if (t === "string") {
    return JSON.stringify(value);
  }

  if (t !== "object") {
    // undefined, function, symbol → not valid JSON values in strict mode
    throw new Error("JCS: unsupported value type: " + t);
  }

  if (Array.isArray(value)) {
    const items = value.map((item) => {
      if (typeof item === "undefined") {
        // JCS/JSON: undefined in array becomes null in stringify,
        // but strict JCS often rejects. We map to null for stability.
        return "null";
      }
      return canonicalJsonInternal(item);
    });
    return "[" + items.join(",") + "]";
  }

  // Plain object – sort keys (UTF-16 code unit order via JS string compare)
  const keys = Object.keys(value).sort();
  const parts = [];

  for (const key of keys) {
    const v = value[key];
    if (typeof v === "undefined") continue; // drop undefined props
    parts.push(JSON.stringify(key) + ":" + canonicalJsonInternal(v));
  }

  return "{" + parts.join(",") + "}";
}

/**
 * Public canonical entry point.
 * Uses `canonicalize` package if installed, otherwise internal fallback.
 */
function canonicalJson(value) {
  if (typeof canonicalizeLib === "function") {
    const out = canonicalizeLib(value);
    if (typeof out !== "string") {
      throw new Error("canonicalize package returned non-string");
    }
    return out;
  }
  return canonicalJsonInternal(value);
}

/**
 * content_hash = "sha256:" + hex(SHA256(UTF-8 of canonical JSON))
 */
function contentHash(obj) {
  const canonical = canonicalJson(obj);
  const digest = crypto.createHash("sha256").update(canonical, "utf8").digest("hex");
  return "sha256:" + digest;
}

class EvidenceWriter {
  constructor(options = {}) {
    this.dir = options.dir || DEFAULT_DIR;
    this.product = options.product || "bao-ai-trading";
    ensureDir(this.dir);
  }

  _filePath() {
    const day = new Date().toISOString().slice(0, 10);
    return path.join(this.dir, `signals-${day}.jsonl`);
  }

  recordSignalDecision({
    type = "SIGNAL_DECISION",
    status,
    signal,
    risk_reward,
    analysis,
    decision,
    principal,
    stage,
    errors,
    message,
  }) {
    const evidence_id = uuidv4();
    const timestamp = new Date().toISOString();

    const body = {
      evidence_id,
      product: this.product,
      type,
      status,
      timestamp,
      stage: stage || null,
      signal: signal || null,
      risk_reward: risk_reward || null,
      analysis: analysis || null,
      decision: decision || null,
      errors: errors || null,
      message: message || null,
      principal: principal
        ? { id: principal.id, role: principal.role }
        : { id: "system", role: "SYSTEM" },
    };

    const hashSource = { ...body };
    delete hashSource.evidence_id;

    body.content_hash = contentHash(hashSource);

    const line = JSON.stringify(body) + "\n";
    fs.appendFileSync(this._filePath(), line, "utf8");

    return body;
  }
}

module.exports = {
  EvidenceWriter,
  contentHash,
  canonicalJson,
  canonicalJsonInternal,
};
