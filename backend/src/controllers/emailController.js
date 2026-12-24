const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { sendSuccess } = require('../utils/ApiResponse');
const EmailLog = require('../models/EmailLog');
const Application = require('../models/Application');
const Profile = require('../models/Profile');
const Recruiter = require('../models/Recruiter');
const { handleRecruiterReply } = require('../services/replyHandlingService');
const { sendOrRecordEmail } = require('../services/emailSendService');
const aiEmailDraftService = require('../services/aiEmailDraftService');

// Phase 2: "send" actually sends through the connected Gmail account when
// one is connected (see services/emailSendService.js). When Gmail is not
// connected, it keeps the Phase 1 behavior exactly: a manual record of
// "I sent this myself" with nothing actually delivered.

const listAll = asyncHandler(async (req, res) => {
  const { page, limit } = req.pagination;
  const q = req.query;
  const filter = { userId: req.user.id };
  if (q.applicationId) filter.applicationId = q.applicationId;
  if (q.recruiterId) filter.recruiterId = q.recruiterId;
  if (q.direction) filter.direction = q.direction;
  if (q.status) filter.status = q.status;
  if (q.emailType) filter.emailType = q.emailType;
  if (q.subject) filter.subject = { $regex: q.subject.trim(), $options: 'i' };

  const [items, total] = await Promise.all([
    EmailLog.find(filter)
      .populate({ path: 'applicationId', select: 'companyId jobId', populate: [{ path: 'companyId', select: 'name' }, { path: 'jobId', select: 'title' }] })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    EmailLog.countDocuments(filter),
  ]);

  sendSuccess(res, 200, items, { page, limit, total, totalPages: Math.ceil(total / limit) });
});

const listForApplication = asyncHandler(async (req, res) => {
  const items = await EmailLog.find({ userId: req.user.id, applicationId: req.params.id }).sort({ createdAt: -1 }).lean();
  sendSuccess(res, 200, items);
});

async function assertApplicationOwned(userId, applicationId) {
  const application = await Application.findOne({ _id: applicationId, userId });
  if (!application) throw ApiError.notFound('Application not found');
  return application;
}

const createDraft = asyncHandler(async (req, res) => {
  await assertApplicationOwned(req.user.id, req.body.applicationId);
  const draft = await EmailLog.create({ ...req.body, userId: req.user.id, direction: 'sent', status: 'draft' });
  sendSuccess(res, 201, draft);
});

const send = asyncHandler(async (req, res) => {
  const application = await assertApplicationOwned(req.user.id, req.body.applicationId);
  const emailLog = await sendOrRecordEmail({ userId: req.user.id, application, ...req.body });
  sendSuccess(res, 200, emailLog);
});

const createReceived = asyncHandler(async (req, res) => {
  const application = await assertApplicationOwned(req.user.id, req.body.applicationId);
  const emailLog = await EmailLog.create({ ...req.body, userId: req.user.id, direction: 'received', status: 'received', receivedAt: req.body.receivedAt || new Date() });

  // PRD 5.9 rule 5 / Phase 2 §7: a recruiter reply stops automated
  // follow-ups immediately and moves the status forward, regardless of
  // whether it was logged manually (here) or found by Gmail sync.
  await handleRecruiterReply({ userId: req.user.id, application, reason: 'Recruiter reply received (manually logged)' });

  sendSuccess(res, 201, emailLog);
});

const markFailed = asyncHandler(async (req, res) => {
  const emailLog = await EmailLog.findOne({ _id: req.params.id, userId: req.user.id });
  if (!emailLog) throw ApiError.notFound('Email log not found');
  emailLog.status = 'failed';
  emailLog.failureReason = req.body.failureReason || emailLog.failureReason;
  await emailLog.save();
  sendSuccess(res, 200, emailLog);
});

// AI drafts a subject/body for review - nothing is saved or sent here
// (PRD Phase 2 §4: "review-before-send workflow").
const aiDraft = asyncHandler(async (req, res) => {
  const application = await Application.findOne({ _id: req.body.applicationId, userId: req.user.id })
    .populate('jobId')
    .populate('companyId')
    .populate('recruiterIds');
  if (!application) throw ApiError.notFound('Application not found');

  const profile = await Profile.findOne({ userId: req.user.id }).lean();
  const draft = await aiEmailDraftService.draftEmail({
    profile,
    job: application.jobId,
    company: application.companyId,
    recruiter: application.recruiterIds?.[0] || null,
    kind: req.body.kind,
  });
  sendSuccess(res, 200, draft);
});

const listUnmatched = asyncHandler(async (req, res) => {
  const { page, limit } = req.pagination;
  const filter = { userId: req.user.id, matchStatus: 'unmatched' };
  const [items, total] = await Promise.all([
    EmailLog.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    EmailLog.countDocuments(filter),
  ]);
  sendSuccess(res, 200, items, { page, limit, total, totalPages: Math.ceil(total / limit) });
});

const linkUnmatched = asyncHandler(async (req, res) => {
  const emailLog = await EmailLog.findOne({ _id: req.params.id, userId: req.user.id });
  if (!emailLog) throw ApiError.notFound('Email log not found');
  const application = await assertApplicationOwned(req.user.id, req.body.applicationId);

  emailLog.applicationId = application._id;
  emailLog.matchStatus = 'matched';
  if (!emailLog.recruiterId) {
    const recruiter = await Recruiter.findOne({ userId: req.user.id, normalizedEmail: (emailLog.from || emailLog.to).toLowerCase().trim() });
    if (recruiter) emailLog.recruiterId = recruiter._id;
  }
  await emailLog.save();
  sendSuccess(res, 200, emailLog);
});

module.exports = { listAll, listForApplication, createDraft, send, createReceived, markFailed, aiDraft, listUnmatched, linkUnmatched };
