const express = require('express');
const validate = require('../middleware/validate');
const { updateQuestionSchema } = require('../validators/interviewValidators');
const ctrl = require('../controllers/interviewController');

const router = express.Router();

router.put('/:id', validate(updateQuestionSchema), ctrl.updateQuestion);

module.exports = router;
