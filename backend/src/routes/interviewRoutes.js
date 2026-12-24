const express = require('express');
const validate = require('../middleware/validate');
const parsePagination = require('../middleware/pagination');
const { createInterviewSchema, updateInterviewSchema, createQuestionSchema } = require('../validators/interviewValidators');
const ctrl = require('../controllers/interviewController');

const router = express.Router();

router.get('/', parsePagination, ctrl.list);
router.post('/', validate(createInterviewSchema), ctrl.create);
router.get('/:id', ctrl.getById);
router.put('/:id', validate(updateInterviewSchema), ctrl.update);
router.post('/:id/questions', validate(createQuestionSchema), ctrl.addQuestion);

module.exports = router;
