/**
 * Small utility to verify content_hash of an evidence record.
 * Usage:
 *   node evidence/verify_hash.js path/to/signals-YYYY-MM-DD.jsonl
 * or pipe a single JSON line.
 */

const fs = require("fs");
const { contentHash } = require("./writer");

function verifyRecord(record) {
  if (!record || typeof record !== "object") {
    return { ok: false, error: "invalid record" };
  }

  const stored = record.content_hash;
  if (!stored || typeof stored !== "string") {
    return { ok: false, error: "missing content_hash" };
  }

  const hashSource = { ...record };
  delete hashSource.evidence_id;
  delete hashSource.content_hash;

  const computed = contentHash(hashSource);
  const match = computed === stored;

  return {
    ok: match,
    evidence_id: record.evidence_id,
    status: record.status,
    stored,
    computed,
  };
}

function main() {
  const file = process.argv[2];

  if (!file) {
    console.error("Usage: node evidence/verify_hash.js <file.jsonl>");
    process.exit(1);
  }

  const text = fs.readFileSync(file, "utf8");
  const lines = text.split("\n").filter((l) => l.trim().length > 0);

  let passed = 0;
  let failed = 0;

  for (const line of lines) {
    let record;
    try {
      record = JSON.parse(line);
    } catch (e) {
      console.error("PARSE_ERROR", e.message);
      failed++;
      continue;
    }

    const result = verifyRecord(record);
    if (result.ok) {
      passed++;
      console.log("OK", result.evidence_id, result.status);
    } else {
      failed++;
      console.error("FAIL", result.evidence_id || "?", result.error || "hash mismatch");
      console.error("  stored  :", result.stored);
      console.error("  computed:", result.computed);
    }
  }

  console.log("");
  console.log(`Verified: ${passed} ok, ${failed} failed, total ${passed + failed}`);
  process.exit(failed > 0 ? 1 : 0);
}

if (require.main === module) {
  main();
}

module.exports = { verifyRecord };
