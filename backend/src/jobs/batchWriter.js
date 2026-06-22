// BATCH WRITES (class notes + requirements section 8).
//
// A search does NOT write to Postgres directly. It goes into an in-memory buffer that
// aggregates repeated queries. A background timer (or hitting BATCH_SIZE) flushes the
// whole buffer to Postgres in ONE batched write. So 1000 searches for "iphone" become
// a single "+1000" write.

const config = require('../config');
const db = require('../db/queries');
const cache = require('../cache/cache');

const buffer = new Map(); // query -> pending count (aggregated)
let enqueued = 0;
let flushes = 0;
let timer = null;
let flushing = false;

function enqueue(query) {
  enqueued += 1;
  buffer.set(query, (buffer.get(query) || 0) + 1);
  if (buffer.size >= config.batchSize) flush(); // size trigger
}

async function flush() {
  if (flushing || buffer.size === 0) return 0;
  flushing = true;

  // Snapshot + clear so searches arriving mid-flush just go into the next batch.
  const queries = [];
  const deltas = [];
  for (const [q, d] of buffer) { queries.push(q); deltas.push(d); }
  buffer.clear();

  try {
    await db.upsertBatch(queries, deltas); // ONE DB write for the whole batch
    await Promise.all(queries.map((q) => cache.invalidatePrefixesOf(q)));
    flushes += 1;
    const searches = deltas.reduce((a, b) => a + b, 0);
    console.log(`[batch] ${searches} searches across ${queries.length} queries -> 1 DB write`);
    return queries.length;
  } catch (err) {
    // Transient DB error: put the counts back so nothing is lost.
    console.error('[batch] flush failed, re-buffering:', err.message);
    for (let i = 0; i < queries.length; i++) {
      buffer.set(queries[i], (buffer.get(queries[i]) || 0) + deltas[i]);
    }
    return 0;
  } finally {
    flushing = false;
  }
}

function start() {
  if (!timer) timer = setInterval(flush, config.batchFlushIntervalMs);
}

async function stop() {
  if (timer) clearInterval(timer);
  await flush(); // graceful shutdown: flush whatever is buffered
}

function stats() {
  return {
    enqueued_searches: enqueued,
    db_write_batches: flushes,
    currently_buffered: buffer.size,
    batch_size: config.batchSize,
    avg_searches_per_write: flushes ? Math.round((enqueued / flushes) * 10) / 10 : 0,
  };
}

module.exports = { enqueue, flush, start, stop, stats };
