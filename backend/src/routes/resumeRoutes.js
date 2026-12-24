const express = require('express');
const validate = require('../middleware/validate');
const { updateResumeSchema } = require('../validators/resumeValidators');
const { resumeUpload } = require('../middleware/upload');
const ctrl = require('../controllers/resumeController');

const router = express.Router();

router.get('/', ctrl.list);
router.post('/', resumeUpload.single('file'), ctrl.create);
router.put('/:id', validate(updateResumeSchema), ctrl.update);
router.get('/:id/file', ctrl.getFile);
router.post('/:id/analyze', ctrl.analyze);

module.exports = router;
