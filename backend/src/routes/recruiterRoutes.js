const express = require('express');
const validate = require('../middleware/validate');
const parsePagination = require('../middleware/pagination');
const { createRecruiterSchema, updateRecruiterSchema } = require('../validators/recruiterValidators');
const ctrl = require('../controllers/recruiterController');

const router = express.Router();

router.get('/', parsePagination, ctrl.list);
router.post('/', validate(createRecruiterSchema), ctrl.create);
router.get('/:id', ctrl.getById);
router.put('/:id', validate(updateRecruiterSchema), ctrl.update);

module.exports = router;
