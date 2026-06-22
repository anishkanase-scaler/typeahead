const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const ops = require('../controllers/opsController');

const router = express.Router();
router.get('/stats', asyncHandler(ops.stats));
router.get('/batch/stats', asyncHandler(ops.batchStats));
router.post('/batch/flush', asyncHandler(ops.batchFlush));
router.get('/health', asyncHandler(ops.health));
router.get('/config', asyncHandler(ops.appConfig));
module.exports = router;
