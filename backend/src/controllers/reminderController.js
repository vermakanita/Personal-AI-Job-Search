const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { sendSuccess } = require('../utils/ApiResponse');
const Reminder = require('../models/Reminder');
const Profile = require('../models/Profile');

const list = asyncHandler(async (req, res) => {
  const { page, limit } = req.pagination;
  const q = req.query;
  const filter = { userId: req.user.id };
  if (q.status) filter.status = q.status;
  if (q.relatedType) filter.relatedType = q.relatedType;
  if (q.overdue === 'true') {
    filter.status = 'pending';
    filter.reminderAt = { $lt: new Date() };
  }
  if (q.upcoming === 'true') {
    filter.status = 'pending';
    filter.reminderAt = { $gte: new Date() };
  }

  const [items, total] = await Promise.all([
    Reminder.find(filter).sort({ reminderAt: 1 }).skip((page - 1) * limit).limit(limit).lean(),
    Reminder.countDocuments(filter),
  ]);

  sendSuccess(res, 200, items, { page, limit, total, totalPages: Math.ceil(total / limit) });
});

const create = asyncHandler(async (req, res) => {
  const profile = await Profile.findOne({ userId: req.user.id });
  if (!profile) throw ApiError.badRequest('Create your profile first (Settings) before creating reminders.');

  const deduplicationKey = req.body.relatedId
    ? `${req.body.relatedType}:${req.body.relatedId}:${req.body.title.trim().toLowerCase()}`
    : '';

  if (deduplicationKey) {
    const existing = await Reminder.findOne({ userId: req.user.id, deduplicationKey, status: 'pending' });
    if (existing) throw ApiError.conflict('A pending reminder already exists for this event.', { existing });
  }

  const reminder = await Reminder.create({ ...req.body, userId: req.user.id, profileId: profile._id, deduplicationKey });
  sendSuccess(res, 201, reminder);
});

const update = asyncHandler(async (req, res) => {
  const reminder = await Reminder.findOne({ _id: req.params.id, userId: req.user.id });
  if (!reminder) throw ApiError.notFound('Reminder not found');
  Object.assign(reminder, req.body);
  await reminder.save();
  sendSuccess(res, 200, reminder);
});

const updateStatus = asyncHandler(async (req, res) => {
  const reminder = await Reminder.findOne({ _id: req.params.id, userId: req.user.id });
  if (!reminder) throw ApiError.notFound('Reminder not found');
  reminder.status = req.body.status;
  if (req.body.status === 'snoozed' && req.body.snoozeUntil) {
    reminder.reminderAt = req.body.snoozeUntil;
    reminder.status = 'pending';
  }
  await reminder.save();
  sendSuccess(res, 200, reminder);
});

module.exports = { list, create, update, updateStatus };
