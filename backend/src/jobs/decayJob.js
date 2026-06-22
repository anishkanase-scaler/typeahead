// TRENDING DECAY (class notes: "every night, count = count * 0.9").
//
// On a timer we multiply every recent_count by DECAY_FACTOR. Recent searches keep
// topping it back up; queries that stop being searched fade away. This is what stops
// a short-lived spike from ranking forever. (The interval is seconds here so you can
// watch it in a demo; in production it would run nightly.)

const config = require('../config');
const db = require('../db/queries');

let timer = null;

function start() {
  if (timer) return;
  timer = setInterval(async () => {
    try {
      const n = await db.decayRecentCounts(config.decayFactor);
      if (n > 0) console.log(`[decay] recent_count *= ${config.decayFactor} on ${n} rows`);
    } catch (err) {
      console.error('[decay] failed:', err.message);
    }
  }, config.decayIntervalMs);
}

function stop() {
  if (timer) clearInterval(timer);
}

module.exports = { start, stop };
