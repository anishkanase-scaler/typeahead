const searchService = require('../services/searchService');

// POST /search  { "query": "..." }  -> { "message": "Searched" }
function search(req, res) {
  res.json(searchService.submit((req.body && req.body.query) || ''));
}

module.exports = { search };
