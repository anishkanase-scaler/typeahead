// Mounts the per-resource route modules. The three endpoints the assignment requires
// are /suggest, /search and /cache/debug; the rest support the UI and the perf report.
const express = require('express');

const router = express.Router();
router.use(require('./suggest'));
router.use(require('./search'));
router.use(require('./trending'));
router.use(require('./cache'));
router.use(require('./ops'));

module.exports = router;
