// The READ path: cache-aside.
//   1. look in Redis (the node chosen by consistent hashing)
//   2. on a miss, ask Postgres and store the result in Redis with a TTL
const config = require('../config');
const db = require('../db/queries');
const cache = require('../cache/cache');
const metrics = require('../utils/metrics');
const { normalize } = require('../utils/normalize');

async function suggest(rawPrefix, mode) {
  const t0 = process.hrtime.bigint();
  const prefix = normalize(rawPrefix);

  let suggestions = [];
  let source = 'none';

  if (prefix.length >= config.minPrefix) {
    const cached = await cache.get(mode, prefix); // step 1: cache
    if (cached) {
      suggestions = cached;
      source = 'cache';
    } else {
      suggestions = await db.prefixSearch(prefix, mode, config.maxSuggestions); // step 2: DB
      await cache.set(mode, prefix, suggestions); // remember for next time
      source = 'db';
    }
  }

  metrics.recordLatency('suggest', elapsedMs(t0));
  return { prefix, mode, source, suggestions };
}

function elapsedMs(startNanos) {
  return Number(process.hrtime.bigint() - startNanos) / 1e6;
}

module.exports = { suggest };
