const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const { trending } = require('../controllers/trendingController');

const router = express.Router();
router.get('/trending', asyncHandler(trending));
module.exports = router;
