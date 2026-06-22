// The distributed cache: one Redis client per logical node, with the consistent-hash
// ring deciding which node owns each prefix. Stores `suggest:<mode>:<prefix>` -> top-10 list.

const Redis = require('ioredis');
const ConsistentHashRing = require('./ring');
const config = require('../config');
const metrics = require('../utils/metrics');

const MODES = ['basic', 'trending'];

// Build one client per node, keyed by the node label (e.g. "redis-0").
const clients = {};
for (const node of config.redisNodes) {
  clients[node.label] = new Redis({
    host: node.host,
    port: node.port,
    maxRetriesPerRequest: 3,
  });
}

const ring = new ConsistentHashRing(
  config.redisNodes.map((n) => n.label),
  config.cacheVnodes,
);

const keyOf = (mode, prefix) => `suggest:${mode}:${prefix}`;
const clientForPrefix = (prefix) => clients[ring.nodeFor(prefix)];

// Cache-aside read. Returns the cached list or null, and records the hit/miss.
async function get(mode, prefix) {
  const raw = await clientForPrefix(prefix).get(keyOf(mode, prefix));
  metrics.recordCache(raw != null);
  return raw ? JSON.parse(raw) : null;
}

async function set(mode, prefix, value) {
  await clientForPrefix(prefix).set(
    keyOf(mode, prefix),
    JSON.stringify(value),
    'EX',
    config.cacheTtlSeconds, // TTL so stale data never lives forever
  );
}

// After a query's count changes, its cached lists for every prefix may be wrong.
// Drop them (both modes) so the next read recomputes from Postgres.
async function invalidatePrefixesOf(query) {
  const ops = [];
  for (let i = 1; i <= Math.min(query.length, 20); i++) {
    const prefix = query.slice(0, i);
    const client = clientForPrefix(prefix);
    for (const mode of MODES) ops.push(client.del(keyOf(mode, prefix)));
  }
  await Promise.all(ops);
}

// Powers GET /cache/debug — which node owns the prefix, and is it cached?
async function debug(prefix, mode) {
  const nodeId = ring.nodeFor(prefix);
  const exists = await clients[nodeId].exists(keyOf(mode, prefix));
  return { prefix, mode, key: keyOf(mode, prefix), node: nodeId, hit: exists === 1 };
}

// Powers GET /cache/stats — per-node ring share + how many keys each node currently holds.
async function perNodeStats() {
  const dist = ring.distribution();
  const out = [];
  for (const nodeId of Object.keys(clients)) {
    let cachedKeys = -1;
    try { cachedKeys = await clients[nodeId].dbsize(); } catch (_) { /* node down */ }
    out.push({ node: nodeId, vnodes: dist[nodeId], cached_keys: cachedKeys });
  }
  return out;
}

async function quit() {
  await Promise.all(Object.values(clients).map((c) => c.quit().catch(() => {})));
}

module.exports = { get, set, invalidatePrefixesOf, debug, perNodeStats, quit, ring };
