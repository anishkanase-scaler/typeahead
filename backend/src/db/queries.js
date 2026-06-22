// All SQL lives here — plain parameterized queries, no ORM.
const pool = require('./pool');
const config = require('../config');
const metrics = require('../utils/metrics');

async function ensureSchema() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS queries (
      query        TEXT PRIMARY KEY,
      total_count  BIGINT NOT NULL DEFAULT 0,
      recent_count BIGINT NOT NULL DEFAULT 0,
      updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
    )`);
  // text_pattern_ops lets "WHERE query LIKE 'app%'" use this index regardless of locale.
  await pool.query(
    `CREATE INDEX IF NOT EXISTS idx_query_prefix ON queries (query text_pattern_ops)`);
}

async function count() {
  metrics.recordDbRead();
  const { rows } = await pool.query('SELECT COUNT(*)::bigint AS n FROM queries');
  return Number(rows[0].n);
}

// escape LIKE wildcards so a prefix like "100%" is treated literally
function escapeLike(s) {
  return s.replace(/([%_\\])/g, '\\$1');
}

// Top suggestions that START WITH the prefix.
//   basic    -> order by total_count
//   trending -> order by (total_count + alpha * recent_count)   (recency-aware)
// Response shape is identical for both modes; only the ORDER BY differs.
async function prefixSearch(prefix, mode, limit) {
  metrics.recordDbRead();
  const pattern = escapeLike(prefix) + '%';
  let sql;
  let params;
  if (mode === 'trending') {
    sql = `SELECT query, total_count FROM queries
            WHERE query LIKE $1
            ORDER BY (total_count + $2 * recent_count) DESC
            LIMIT $3`;
    params = [pattern, config.recencyAlpha, limit];
  } else {
    sql = `SELECT query, total_count FROM queries
            WHERE query LIKE $1
            ORDER BY total_count DESC
            LIMIT $2`;
    params = [pattern, limit];
  }
  const { rows } = await pool.query(sql, params);
  return rows.map((r) => ({ query: r.query, count: Number(r.total_count) }));
}

// One batched write for the whole buffer. Each query adds its delta to BOTH counts.
// UNNEST turns two arrays into rows, so this is a single statement.
async function upsertBatch(queries, deltas) {
  if (queries.length === 0) return;
  metrics.recordDbWrite();
  await pool.query(
    `INSERT INTO queries (query, total_count, recent_count)
     SELECT q, d, d FROM UNNEST($1::text[], $2::bigint[]) AS t(q, d)
     ON CONFLICT (query) DO UPDATE SET
        total_count  = queries.total_count  + EXCLUDED.total_count,
        recent_count = queries.recent_count + EXCLUDED.recent_count,
        updated_at   = now()`,
    [queries, deltas]);
}

// For the trending UI section: highest recent activity.
async function topTrending(limit) {
  metrics.recordDbRead();
  const { rows } = await pool.query(
    `SELECT query, total_count, recent_count FROM queries
      WHERE recent_count > 0
      ORDER BY recent_count DESC
      LIMIT $1`, [limit]);
  return rows.map((r) => ({
    query: r.query,
    total_count: Number(r.total_count),
    recent_count: Number(r.recent_count),
  }));
}

// The decay job: fade recent activity so short-lived spikes don't rank forever.
async function decayRecentCounts(factor) {
  metrics.recordDbWrite();
  const res = await pool.query(
    `UPDATE queries SET recent_count = FLOOR(recent_count * $1) WHERE recent_count > 0`,
    [factor]);
  return res.rowCount;
}

// Used by the seed script: set total_count from the dataset, recent_count = 0.
async function insertSeedBatch(queries, counts) {
  await pool.query(
    `INSERT INTO queries (query, total_count, recent_count)
     SELECT q, c, 0 FROM UNNEST($1::text[], $2::bigint[]) AS t(q, c)
     ON CONFLICT (query) DO UPDATE SET total_count = EXCLUDED.total_count, recent_count = 0`,
    [queries, counts]);
}

module.exports = {
  ensureSchema, count, prefixSearch, upsertBatch, topTrending, decayRecentCounts, insertSeedBatch,
};
