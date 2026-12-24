const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { sendSuccess } = require('../utils/ApiResponse');
const Profile = require('../models/Profile');

const getProfile = asyncHandler(async (req, res) => {
  const profile = await Profile.findOne({ userId: req.user.id });
  if (!profile) throw ApiError.notFound('Profile not found');
  sendSuccess(res, 200, profile);
});

// Nested settings objects (preferences, preferredExperienceRange,
// automation) are merged field-by-field rather than $set wholesale - a
// partial update like { automation: { enabled: true } } must not silently
// wipe out dailySendCap/matchScoreThreshold, since that cap is a real
// safety mechanism, not just a cosmetic default.
const NESTED_OBJECT_FIELDS = ['preferences', 'preferredExperienceRange', 'automation'];

const updateProfile = asyncHandler(async (req, res) => {
  const profile = await Profile.findOne({ userId: req.user.id });
  if (!profile) throw ApiError.notFound('Profile not found');

  const { ...rest } = req.body;
  for (const field of NESTED_OBJECT_FIELDS) {
    if (rest[field]) {
      profile[field] = { ...(profile[field]?.toObject?.() ?? profile[field] ?? {}), ...rest[field] };
      delete rest[field];
    }
  }
  Object.assign(profile, rest);

  await profile.save();
  sendSuccess(res, 200, profile);
});

module.exports = { getProfile, updateProfile };
