const suggestService = require('../services/suggestService');
const { resolveMode } = require('../utils/mode');

// GET /suggest?q=<prefix>  (mode via X-Ranking-Mode header; route is fixed)
async function suggest(req, res) {
  res.json(await suggestService.suggest(req.query.q || '', resolveMode(req)));
}

module.exports = { suggest };
