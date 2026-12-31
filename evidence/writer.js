/**
 * Evidence Writer – Phase 1
 *
 * Append-only JSONL evidence log for accepted / rejected signals.
 * Designed to be compatible with future BaoXtra Evidence Store (Ed25519 + chain).
 *
 * Format (one JSON object per line):
 * {
 *   evidence_id, product, type, timestamp,
 *   signal, decision, risk_reward, analysis,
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

function contentHash(obj) {
  const canonical = JSON.stringify(obj, Object.keys(obj).sort());
  return "sha256:" + crypto.createHash("sha256").update(canonical).digest("hex");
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
   * Record a signal decision (ACCEPT / REJECT / WAITING).
   * Returns the evidence record.
   */
  recordSignalDecision({
    type = "SIGNAL_DECISION",
    status,          // accepted | rejected | waiting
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

    // content_hash excludes evidence_id itself for stability if needed later
    const hashSource = { ...body };
    delete hashSource.evidence_id;
    body.content_hash = contentHash(hashSource);

    const line = JSON.stringify(body) + "\n";
    fs.appendFileSync(this._filePath(), line, "utf8");

    return body;
  }
}

module.exports = { EvidenceWriter, contentHash };
