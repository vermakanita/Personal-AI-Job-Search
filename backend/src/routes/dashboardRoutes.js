const express = require('express');
const ctrl = require('../controllers/dashboardController');

const router = express.Router();

router.get('/summary', ctrl.getSummary);
router.get('/activity', ctrl.getActivity);
router.get('/upcoming', ctrl.getUpcoming);

module.exports = router;
