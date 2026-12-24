const express = require('express');
const validate = require('../middleware/validate');
const parsePagination = require('../middleware/pagination');
const { createCompanySchema, updateCompanySchema } = require('../validators/companyValidators');
const ctrl = require('../controllers/companyController');

const router = express.Router();

router.get('/', parsePagination, ctrl.list);
router.post('/', validate(createCompanySchema), ctrl.create);
router.get('/:id', ctrl.getById);
router.put('/:id', validate(updateCompanySchema), ctrl.update);
router.post('/:id/archive', ctrl.archive);

module.exports = router;
