/**
 * Evidence Writer – Phase 1 (hardened)
 *
 * Append-only JSONL evidence log for accepted / rejected / waiting signals.
 * Designed to be compatible with future BaoXtra Evidence Store (Ed25519 + chain).
 *
 * content_hash uses deterministic canonical JSON (key-sorted, no whitespace)
 * similar to RFC 8785 JCS, then SHA-256.
 *
 * Format (one JSON object per line):
 * {
 *   evidence_id, product, type, status, timestamp, stage,
 *   signal, risk_reward, analysis, decision, errors, message,
 *   principal, content_hash
 * }
 */

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { v4: uuidv4 } = require("uuid");

const DEFAULT_DIR = path.join(process.cwd(), "evidence", "runtime");

function ensureDir(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

/**
 * Produce a deterministic canonical JSON string.
 * - Object keys sorted at every level
 * - No extra whitespace
 * - Arrays preserve order
 * - Compatible in spirit with RFC 8785 (JCS)
 */
function canonicalJson(value) {
  if (value === null) {
    return "null";
  }

  const t = typeof value;

  if (t === "boolean" || t === "number") {
    // JSON.stringify handles finite numbers & booleans correctly
    return JSON.stringify(value);
  }

  if (t === "string") {
    return JSON.stringify(value);
  }

  if (t !== "object") {
    // undefined, function, symbol → treat as null for stability
    return "null";
  }

  if (Array.isArray(value)) {
    const items = value.map((item) => canonicalJson(item));
    return "[" + items.join(",") + "]";
  }

  // Plain object – sort keys
  const keys = Object.keys(value).sort();
  const parts = [];

  for (const key of keys) {
    const v = value[key];
    // Skip undefined so hash stays stable
    if (typeof v === "undefined") continue;
    parts.push(JSON.stringify(key) + ":" + canonicalJson(v));
  }

  return "{" + parts.join(",") + "}";
}

/**
 * content_hash = "sha256:" + hex(SHA256(canonicalJson(obj)))
 */
function contentHash(obj) {
  const canonical = canonicalJson(obj);
  const digest = crypto.createHash("sha256").update(canonical, "utf8").digest("hex");
  return "sha256:" + digest;
}

class EvidenceWriter {
  /**
   * @param {object} options
   * @param {string} [options.dir] - directory to store evidence files
   * @param {string} [options.product] - product name (default: bao-ai-trading)
   */
  constructor(options = {}) {
    this.dir = options.dir || DEFAULT_DIR;
    this.product = options.product || "bao-ai-trading";
    ensureDir(this.dir);
  }

  _filePath() {
    const day = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
    return path.join(this.dir, `signals-${day}.jsonl`);
  }

  /**
   * Record a signal decision (accepted | rejected | waiting).
   * Returns the full evidence record (including evidence_id + content_hash).
   *
   * content_hash is computed over the body **excluding**:
   *   - evidence_id
   *   - content_hash itself
   * so the hash remains stable and can later be signed.
   */
  recordSignalDecision({
    type = "SIGNAL_DECISION",
    status, // accepted | rejected | waiting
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

    // Hash source: everything except evidence_id and content_hash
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
};
