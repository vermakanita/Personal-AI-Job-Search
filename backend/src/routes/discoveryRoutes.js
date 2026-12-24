const express = require('express');
const parsePagination = require('../middleware/pagination');
const ctrl = require('../controllers/discoveryController');

const router = express.Router();

router.get('/config', ctrl.getConfig);
router.get('/runs', parsePagination, ctrl.listRuns);
router.get('/jobs', parsePagination, ctrl.listDiscoveredJobs);
router.post('/run-now', ctrl.runNow);

module.exports = router;
