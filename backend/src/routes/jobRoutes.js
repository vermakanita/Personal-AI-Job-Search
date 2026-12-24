const express = require('express');
const validate = require('../middleware/validate');
const parsePagination = require('../middleware/pagination');
const { createJobSchema, updateJobSchema, updateJobStateSchema } = require('../validators/jobValidators');
const ctrl = require('../controllers/jobController');

const router = express.Router();

router.get('/', parsePagination, ctrl.list);
router.post('/', validate(createJobSchema), ctrl.create);
router.get('/:id', ctrl.getById);
router.put('/:id', validate(updateJobSchema), ctrl.update);
router.patch('/:id/status', validate(updateJobStateSchema), ctrl.updateState);
router.post('/:id/archive', ctrl.archive);

module.exports = router;
