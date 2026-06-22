// Dataset ingestion: read data/query_count.csv -> Postgres in chunks.
// Sets total_count from the file and recent_count = 0 (recency is runtime data,
// never stored in the dataset). Idempotent: re-running re-seeds the same rows.
//
// Runs automatically on first backend startup (if the table is empty), and can be
// run manually with `npm run seed`.

const fs = require('fs');
const readline = require('readline');
const config = require('../src/config');
const db = require('../src/db/queries');
const pool = require('../src/db/pool');

const CHUNK = 2000;

async function ingest() {
  const file = config.datasetPath;
  if (!fs.existsSync(file)) {
    throw new Error(`dataset not found at ${file} (set DATASET_PATH)`);
  }
  await db.ensureSchema();

  const rl = readline.createInterface({
    input: fs.createReadStream(file),
    crlfDelay: Infinity,
  });

  let firstLine = true;
  let queries = [];
  let counts = [];
  let total = 0;

  async function flushChunk() {
    if (queries.length === 0) return;
    await db.insertSeedBatch(queries, counts);
    total += queries.length;
    queries = [];
    counts = [];
    if (total % 20000 === 0) console.log(`[seed] inserted ${total}...`);
  }

  for await (const line of rl) {
    // Skip the "query,count" header row if present.
    if (firstLine) {
      firstLine = false;
      if (/^query\s*,\s*count$/i.test(line.trim())) continue;
    }
    const idx = line.lastIndexOf(','); // split on the LAST comma (count is the tail)
    if (idx <= 0) continue;
    const query = line.slice(0, idx).trim().toLowerCase();
    const count = Number(line.slice(idx + 1).trim());
    if (!query || !Number.isFinite(count)) continue;

    queries.push(query);
    counts.push(count);
    if (queries.length >= CHUNK) await flushChunk();
  }
  await flushChunk();
  console.log(`[seed] done — inserted/updated ${total} queries.`);
  return total;
}

module.exports = { ingest };

// Allow `node scripts/ingest.js` (npm run seed) to run it directly.
if (require.main === module) {
  ingest()
    .then(() => pool.end())
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
