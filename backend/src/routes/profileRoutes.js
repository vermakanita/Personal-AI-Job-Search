const express = require('express');
const validate = require('../middleware/validate');
const { updateProfileSchema } = require('../validators/profileValidators');
const ctrl = require('../controllers/profileController');

const router = express.Router();

// /api/profile and /api/settings both read/write the same Profile document -
// Settings is the same record, grouped differently for the Settings UI
// (search preferences, daily schedule, etc. all live on Profile).
router.get('/', ctrl.getProfile);
router.put('/', validate(updateProfileSchema), ctrl.updateProfile);

module.exports = router;
