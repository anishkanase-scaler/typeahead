const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const { suggest } = require('../controllers/suggestController');

const router = express.Router();
router.get('/suggest', asyncHandler(suggest));
module.exports = router;
