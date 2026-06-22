const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const { search } = require('../controllers/searchController');

const router = express.Router();
router.post('/search', asyncHandler(search));
module.exports = router;
