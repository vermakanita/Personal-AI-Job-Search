const express = require('express');
const ctrl = require('../controllers/integrationController');

const router = express.Router();

router.get('/', ctrl.list);
router.get('/gmail/connect', ctrl.connect);
router.get('/gmail/callback', ctrl.callback);
router.post('/gmail/disconnect', ctrl.disconnect);
router.post('/gmail/sync', ctrl.sync);

module.exports = router;
