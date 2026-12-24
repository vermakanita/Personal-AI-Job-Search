const express = require('express');
const validate = require('../middleware/validate');
const parsePagination = require('../middleware/pagination');
const {
  createApplicationSchema,
  updateApplicationSchema,
  updateStatusSchema,
  followUpSchema,
  pauseFollowUpsSchema,
  sendFollowUpSchema,
} = require('../validators/applicationValidators');
const ctrl = require('../controllers/applicationController');
const emailCtrl = require('../controllers/emailController');

const router = express.Router();

router.get('/', parsePagination, ctrl.list);
router.post('/', validate(createApplicationSchema), ctrl.create);
router.get('/:id', ctrl.getById);
router.put('/:id', validate(updateApplicationSchema), ctrl.update);
router.patch('/:id/status', validate(updateStatusSchema), ctrl.updateStatus);
router.post('/:id/follow-ups', validate(followUpSchema), ctrl.createFollowUp);
router.post('/:id/follow-ups/send-email', validate(sendFollowUpSchema), ctrl.sendFollowUpEmail);
router.post('/:id/pause-follow-ups', validate(pauseFollowUpsSchema), ctrl.pauseFollowUps);
router.post('/:id/archive', ctrl.archive);
router.get('/:id/emails', emailCtrl.listForApplication);

module.exports = router;
