const config = require('../config');
const cache = require('../cache/cache');
const { resolveMode } = require('../utils/mode');

// GET /cache/debug?prefix=<p>  -> which Redis node owns the prefix + hit/miss
async function debug(req, res) {
  const prefix = (req.query.prefix || '').trim().toLowerCase();
  res.json(await cache.debug(prefix, resolveMode(req)));
}

// GET /cache/stats  -> per-node ring share + cached key counts (consistent-hashing spread)
async function stats(req, res) {
  res.json({
    nodes: config.redisNodes.length,
    vnodes_per_node: config.cacheVnodes,
    per_node: await cache.perNodeStats(),
  });
}

module.exports = { debug, stats };
