const express = require('express');
const validate = require('../middleware/validate');
const parsePagination = require('../middleware/pagination');
const { draftSchema, sendSchema, receivedSchema, markFailedSchema, aiDraftSchema, linkEmailSchema } = require('../validators/emailValidators');
const ctrl = require('../controllers/emailController');

const router = express.Router();

router.get('/', parsePagination, ctrl.listAll);
router.get('/unmatched', parsePagination, ctrl.listUnmatched);
router.post('/drafts', validate(draftSchema), ctrl.createDraft);
router.post('/send', validate(sendSchema), ctrl.send);
router.post('/received', validate(receivedSchema), ctrl.createReceived);
router.post('/ai-draft', validate(aiDraftSchema), ctrl.aiDraft);
router.post('/:id/mark-failed', validate(markFailedSchema), ctrl.markFailed);
router.post('/:id/link', validate(linkEmailSchema), ctrl.linkUnmatched);

module.exports = router;
