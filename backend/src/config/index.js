// All configuration in one place, read from environment variables (see .env.example).
require('dotenv').config();

function parseRedisNodes(value) {
  // "redis-0:6379,redis-1:6379" -> [{ label, host, port }, ...]
  return (value || 'localhost:6379').split(',').map((part) => {
    const [host, port] = part.trim().split(':');
    return { label: host, host, port: Number(port) || 6379 };
  });
}

module.exports = {
  port: Number(process.env.PORT) || 8080,

  databaseUrl: process.env.DATABASE_URL || 'postgres://typeahead:typeahead@localhost:5432/typeahead',

  redisNodes: parseRedisNodes(process.env.REDIS_NODES),
  cacheVnodes: Number(process.env.CACHE_VNODES) || 150,
  cacheTtlSeconds: Number(process.env.CACHE_TTL_SECONDS) || 120,

  // default ranking; a request may override it with the X-Ranking-Mode header
  rankingMode: (process.env.RANKING_MODE || 'basic').toLowerCase(),
  recencyAlpha: Number(process.env.RECENCY_ALPHA) || 3,

  decayFactor: Number(process.env.DECAY_FACTOR) || 0.9,
  decayIntervalMs: Number(process.env.DECAY_INTERVAL_MS) || 60000,

  batchSize: Number(process.env.BATCH_SIZE) || 200,
  batchFlushIntervalMs: Number(process.env.BATCH_FLUSH_INTERVAL_MS) || 2000,

  datasetPath: process.env.DATASET_PATH || './data/query_count.csv',
  minPrefix: Number(process.env.MIN_PREFIX) || 1,
  maxSuggestions: Number(process.env.MAX_SUGGESTIONS) || 10,
};
