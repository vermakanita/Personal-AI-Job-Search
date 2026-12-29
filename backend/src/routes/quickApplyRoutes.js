const express = require('express');
const validate = require('../middleware/validate');
const { jobPostingUpload } = require('../middleware/upload');
const { submitQuickApplySchema, draftSocialMessagesSchema } = require('../validators/quickApplyValidators');
const ctrl = require('../controllers/quickApplyController');

const router = express.Router();

router.post('/extract', jobPostingUpload.single('file'), ctrl.extract);
router.post('/social-drafts', validate(draftSocialMessagesSchema), ctrl.draftSocial);
router.post('/', validate(submitQuickApplySchema), ctrl.submit);

module.exports = router;
