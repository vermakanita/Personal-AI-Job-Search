const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { sendSuccess } = require('../utils/ApiResponse');
const Application = require('../models/Application');
const Job = require('../models/Job');
const Profile = require('../models/Profile');
const EmailLog = require('../models/EmailLog');
const Interview = require('../models/Interview');
const Reminder = require('../models/Reminder');
const { findActiveDuplicateApplication } = require('../services/duplicateService');
const { canSendFollowUp, applyFollowUpAttempt, stopFollowUpsIfNeeded } = require('../services/followUpService');
const { logActivity } = require('../services/activityLogService');
const { sendOrRecordEmail } = require('../services/emailSendService');

async function getOwnProfile(userId) {
  const profile = await Profile.findOne({ userId });
  if (!profile) throw ApiError.badRequest('Create your profile first (Settings) before creating applications.');
  return profile;
}

const list = asyncHandler(async (req, res) => {
  const { page, limit } = req.pagination;
  const q = req.query;
  const includeArchived = q.includeArchived === 'true';
  const filter = { userId: req.user.id };
  if (!includeArchived) filter.archivedAt = null;
  if (q.status) filter.status = q.status;
  if (q.companyId) filter.companyId = q.companyId;
  if (q.jobId) filter.jobId = q.jobId;
  if (q.followUpDue === 'true') {
    filter.followUpsPaused = false;
    filter.followUpCount = { $lt: 2 };
    filter.nextFollowUpAt = { $ne: null, $lte: new Date() };
  }

  const [items, total] = await Promise.all([
    Application.find(filter)
      .populate('jobId', 'title')
      .populate('companyId', 'name')
      .populate('recruiterIds', 'name email')
      .sort({ updatedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Application.countDocuments(filter),
  ]);

  sendSuccess(res, 200, items, { page, limit, total, totalPages: Math.ceil(total / limit) });
});

const create = asyncHandler(async (req, res) => {
  const profile = await getOwnProfile(req.user.id);
  const job = await Job.findOne({ _id: req.body.jobId, userId: req.user.id });
  if (!job) throw ApiError.notFound('Job not found');

  const existing = await findActiveDuplicateApplication({ userId: req.user.id, profileId: profile._id, jobId: job._id });
  if (existing && !req.body.force) {
    throw ApiError.conflict('An application already exists for this job.', { existing });
  }

  const { force, status, ...rest } = req.body;
  const application = await Application.create({
    ...rest,
    userId: req.user.id,
    profileId: profile._id,
    companyId: job.companyId,
    status: status || 'Draft',
    statusHistory: [{ status: status || 'Draft', note: 'Application created', changedAt: new Date() }],
    attemptNumber: existing ? existing.attemptNumber + 1 : 1,
    supersedesApplicationId: existing ? existing._id : null,
  });

  // Creating an application for a job marks that job as applied, so the
  // Jobs list and dashboard distinguish discovered/saved/applied correctly.
  await Job.updateOne({ _id: job._id }, { jobState: 'applied' });

  await logActivity({ userId: req.user.id, profileId: profile._id, entityType: 'application', entityId: application._id, action: 'created', newValue: application.toObject() });
  sendSuccess(res, 201, application);
});

const getById = asyncHandler(async (req, res) => {
  const application = await Application.findOne({ _id: req.params.id, userId: req.user.id })
    .populate('jobId')
    .populate('companyId')
    .populate('recruiterIds')
    .populate('resumeId', 'name version originalFileName');
  if (!application) throw ApiError.notFound('Application not found');

  const [emails, interviews, reminders] = await Promise.all([
    EmailLog.find({ userId: req.user.id, applicationId: application._id }).sort({ createdAt: -1 }).lean(),
    Interview.find({ userId: req.user.id, applicationId: application._id }).sort({ interviewDate: -1 }).lean(),
    Reminder.find({ userId: req.user.id, relatedType: 'application', relatedId: application._id }).sort({ reminderAt: -1 }).lean(),
  ]);

  sendSuccess(res, 200, { application, emails, interviews, reminders });
});

const update = asyncHandler(async (req, res) => {
  const application = await Application.findOne({ _id: req.params.id, userId: req.user.id });
  if (!application) throw ApiError.notFound('Application not found');
  const oldValue = application.toObject();
  Object.assign(application, req.body);
  await application.save();
  await logActivity({ userId: req.user.id, entityType: 'application', entityId: application._id, action: 'updated', oldValue, newValue: application.toObject() });
  sendSuccess(res, 200, application);
});

const updateStatus = asyncHandler(async (req, res) => {
  const application = await Application.findOne({ _id: req.params.id, userId: req.user.id });
  if (!application) throw ApiError.notFound('Application not found');

  const oldStatus = application.status;
  application.status = req.body.status;
  application.statusHistory.push({ status: req.body.status, note: req.body.note, changedAt: new Date() });
  if (req.body.status === 'Applied' && !application.appliedAt) application.appliedAt = new Date();

  // Non-negotiable rule #5 / PRD 5.9 rule 5: certain statuses stop follow-ups
  // automatically - never left to the client to remember to do.
  stopFollowUpsIfNeeded(application, { reason: `Status changed to ${req.body.status}` });

  await application.save();
  await logActivity({
    userId: req.user.id,
    entityType: 'application',
    entityId: application._id,
    action: 'status_changed',
    oldValue: { status: oldStatus },
    newValue: { status: application.status },
  });
  sendSuccess(res, 200, application);
});

const createFollowUp = asyncHandler(async (req, res) => {
  const application = await Application.findOne({ _id: req.params.id, userId: req.user.id });
  if (!application) throw ApiError.notFound('Application not found');

  // Backend gate - this is what makes the 2-follow-up cap non-negotiable,
  // regardless of what the frontend already checked (PRD non-negotiable #5).
  applyFollowUpAttempt(application, {
    status: req.body.outcome,
    failureReason: req.body.failureReason,
    emailLogId: req.body.emailLogId,
  });
  if (req.body.nextFollowUpAt !== undefined) application.nextFollowUpAt = req.body.nextFollowUpAt;

  await application.save();
  await logActivity({
    userId: req.user.id,
    entityType: 'application',
    entityId: application._id,
    action: 'follow_up_attempt',
    newValue: { outcome: req.body.outcome, attemptNumber: application.followUpCount },
  });
  sendSuccess(res, 200, application);
});

// Composes/sends one real follow-up email (through Gmail when connected,
// recorded manually otherwise) and applies it against the 2-follow-up cap
// in one request (PRD Phase 2 §8). The cap is checked BEFORE attempting to
// send anything, so a capped-out application never even reaches Gmail.
const sendFollowUpEmail = asyncHandler(async (req, res) => {
  const application = await Application.findOne({ _id: req.params.id, userId: req.user.id });
  if (!application) throw ApiError.notFound('Application not found');

  const check = canSendFollowUp(application);
  if (!check.allowed) throw ApiError.conflict(check.reason);

  const emailType = application.followUpCount === 0 ? 'follow_up_1' : 'follow_up_2';
  const emailLog = await sendOrRecordEmail({
    userId: req.user.id,
    application,
    recruiterId: req.body.recruiterId,
    to: req.body.to,
    subject: req.body.subject,
    body: req.body.body,
    emailType,
  });

  applyFollowUpAttempt(application, {
    status: emailLog.status === 'sent' ? 'sent' : 'failed',
    failureReason: emailLog.failureReason,
    emailLogId: emailLog._id,
  });
  if (req.body.nextFollowUpAt !== undefined) application.nextFollowUpAt = req.body.nextFollowUpAt;
  await application.save();

  await logActivity({
    userId: req.user.id,
    entityType: 'application',
    entityId: application._id,
    action: 'follow_up_attempt',
    newValue: { outcome: emailLog.status, attemptNumber: application.followUpCount, emailLogId: emailLog._id },
  });

  sendSuccess(res, 200, { application, emailLog });
});

const pauseFollowUps = asyncHandler(async (req, res) => {
  const application = await Application.findOne({ _id: req.params.id, userId: req.user.id });
  if (!application) throw ApiError.notFound('Application not found');

  application.followUpsPaused = req.body.paused;
  if (req.body.paused) application.nextFollowUpAt = null;
  if (req.body.reason) application.closedReason = req.body.reason;

  await application.save();
  await logActivity({
    userId: req.user.id,
    entityType: 'application',
    entityId: application._id,
    action: req.body.paused ? 'follow_ups_paused' : 'follow_ups_resumed',
  });
  sendSuccess(res, 200, application);
});

const archive = asyncHandler(async (req, res) => {
  const application = await Application.findOneAndUpdate(
    { _id: req.params.id, userId: req.user.id },
    { archivedAt: new Date() },
    { new: true }
  );
  if (!application) throw ApiError.notFound('Application not found');
  sendSuccess(res, 200, application);
});

module.exports = { list, create, getById, update, updateStatus, createFollowUp, sendFollowUpEmail, pauseFollowUps, archive };
