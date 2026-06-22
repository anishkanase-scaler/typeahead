// Counters for the performance report: DB reads/writes, cache hits/misses,
// search count, and per-endpoint latency (p50/p95/p99). Just numbers + arrays.

const state = {
  dbReads: 0,
  dbWrites: 0,
  cacheHits: 0,
  cacheMisses: 0,
  searches: 0,
  latency: {}, // endpoint -> [ms, ms, ...]
};

const MAX_SAMPLES = 10000;

function recordDbRead(n = 1) { state.dbReads += n; }
function recordDbWrite(n = 1) { state.dbWrites += n; }
function recordSearch() { state.searches += 1; }
function recordCache(hit) { hit ? (state.cacheHits += 1) : (state.cacheMisses += 1); }

function recordLatency(endpoint, ms) {
  const samples = state.latency[endpoint] || (state.latency[endpoint] = []);
  samples.push(ms);
  if (samples.length > MAX_SAMPLES) samples.shift();
}

function pct(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return round(sorted[Math.max(0, idx)]);
}
function round(v) { return Math.round(v * 1000) / 1000; }

function snapshot() {
  const total = state.cacheHits + state.cacheMisses;
  const latency = {};
  for (const [ep, samples] of Object.entries(state.latency)) {
    const sorted = [...samples].sort((a, b) => a - b);
    latency[ep] = {
      count: sorted.length,
      p50: pct(sorted, 50),
      p95: pct(sorted, 95),
      p99: pct(sorted, 99),
      max: sorted.length ? round(sorted[sorted.length - 1]) : 0,
    };
  }
  return {
    db: { reads: state.dbReads, writes: state.dbWrites },
    cache: {
      hits: state.cacheHits,
      misses: state.cacheMisses,
      hit_rate: total ? round((100 * state.cacheHits) / total) : 0,
    },
    searches_submitted: state.searches,
    latency_ms: latency,
  };
}

module.exports = { recordDbRead, recordDbWrite, recordSearch, recordCache, recordLatency, snapshot };
