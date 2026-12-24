const express = require('express');
const validate = require('../middleware/validate');
const parsePagination = require('../middleware/pagination');
const { createReminderSchema, updateReminderSchema, updateReminderStatusSchema } = require('../validators/reminderValidators');
const ctrl = require('../controllers/reminderController');

const router = express.Router();

router.get('/', parsePagination, ctrl.list);
router.post('/', validate(createReminderSchema), ctrl.create);
router.put('/:id', validate(updateReminderSchema), ctrl.update);
router.patch('/:id/status', validate(updateReminderStatusSchema), ctrl.updateStatus);

module.exports = router;
