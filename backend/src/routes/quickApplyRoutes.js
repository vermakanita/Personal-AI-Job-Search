const express = require('express');
const validate = require('../middleware/validate');
const { submitQuickApplySchema } = require('../validators/quickApplyValidators');
const ctrl = require('../controllers/quickApplyController');

const router = express.Router();

router.post('/', validate(submitQuickApplySchema), ctrl.submit);

module.exports = router;
