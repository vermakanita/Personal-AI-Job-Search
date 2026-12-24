const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { sendSuccess } = require('../utils/ApiResponse');
const User = require('../models/User');
const Profile = require('../models/Profile');
const { signToken, cookieOptions } = require('../middleware/auth');
const env = require('../config/env');

// This is a personal, single-user platform (PRD intro). Registration is only
// permitted while no account exists yet, so there is never an open public
// signup endpoint sitting on the internet (security default, documented).
const register = asyncHandler(async (req, res) => {
  const existingCount = await User.countDocuments();
  if (existingCount > 0) {
    throw ApiError.forbidden('Registration is closed: this instance already has an owner account. Log in instead.');
  }

  const { email, password, name } = req.body;
  const passwordHash = await User.hashPassword(password);
  const user = await User.create({ email, passwordHash, name });
  await Profile.create({ userId: user._id, name, email });

  const token = signToken(user._id);
  res.cookie(env.COOKIE_NAME, token, cookieOptions());
  sendSuccess(res, 201, { user: { id: user._id, email: user.email, name: user.name } });
});

const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email: email.toLowerCase() });
  if (!user) throw ApiError.unauthorized('Invalid email or password');

  const valid = await user.verifyPassword(password);
  if (!valid) throw ApiError.unauthorized('Invalid email or password');

  const token = signToken(user._id);
  res.cookie(env.COOKIE_NAME, token, cookieOptions());
  sendSuccess(res, 200, { user: { id: user._id, email: user.email, name: user.name } });
});

const logout = asyncHandler(async (req, res) => {
  res.clearCookie(env.COOKIE_NAME, { path: '/' });
  sendSuccess(res, 200, { loggedOut: true });
});

const me = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id).lean();
  if (!user) throw ApiError.unauthorized();
  sendSuccess(res, 200, { user: { id: user._id, email: user.email, name: user.name } });
});

module.exports = { register, login, logout, me };
