const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const { debug, stats } = require('../controllers/cacheController');

const router = express.Router();
router.get('/cache/debug', asyncHandler(debug));
router.get('/cache/stats', asyncHandler(stats));
module.exports = router;
