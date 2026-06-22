const trendingService = require('../services/trendingService');

// GET /trending  -> top queries by recent activity
async function trending(req, res) {
  res.json(await trendingService.top());
}

module.exports = { trending };
