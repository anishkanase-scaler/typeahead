const config = require('../config');

// Ranking mode: default from RANKING_MODE, optionally overridden per-request by the
// X-Ranking-Mode header. The route never changes — only this internal mode.
function resolveMode(req) {
  const m = (req.get('X-Ranking-Mode') || config.rankingMode).toLowerCase();
  return m === 'trending' ? 'trending' : 'basic';
}

module.exports = { resolveMode };
