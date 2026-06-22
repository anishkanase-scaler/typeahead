// Operational / observability endpoints: metrics, batch, health, config.
const config = require('../config');
const metrics = require('../utils/metrics');
const batchWriter = require('../jobs/batchWriter');
const db = require('../db/queries');

// GET /stats  -> latency p95, cache hit rate, DB read/write counts, batch reduction
function stats(req, res) {
  res.json({ ...metrics.snapshot(), batch: batchWriter.stats() });
}

// GET /batch/stats  -> batch writer stats only
function batchStats(req, res) {
  res.json(batchWriter.stats());
}

// POST /batch/flush  -> force a flush (handy for demos)
async function batchFlush(req, res) {
  res.json({ flushed_queries: await batchWriter.flush() });
}

// GET /health
async function health(req, res) {
  res.json({ status: 'ok', indexed_queries: await db.count() });
}

// GET /config  -> small config the frontend reads on load
function appConfig(req, res) {
  res.json({
    min_prefix_chars: config.minPrefix,
    max_suggestions: config.maxSuggestions,
    ranking_mode_default: config.rankingMode,
  });
}

module.exports = { stats, batchStats, batchFlush, health, appConfig };
