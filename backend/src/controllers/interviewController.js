const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { sendSuccess } = require('../utils/ApiResponse');
const Interview = require('../models/Interview');
const InterviewQuestion = require('../models/InterviewQuestion');
const Application = require('../models/Application');
const { stopFollowUpsIfNeeded } = require('../services/followUpService');
const { bumpStatusForward } = require('../services/statusProgressService');
const { logActivity } = require('../services/activityLogService');

const list = asyncHandler(async (req, res) => {
  const { page, limit } = req.pagination;
  const q = req.query;
  const filter = { userId: req.user.id };
  if (q.applicationId) filter.applicationId = q.applicationId;
  if (q.companyId) filter.companyId = q.companyId;
  if (q.status) filter.status = q.status;
  if (q.upcoming === 'true') {
    filter.status = 'scheduled';
    filter.interviewDate = { $gte: new Date() };
  }

  const [items, total] = await Promise.all([
    Interview.find(filter)
      .populate('companyId', 'name')
      .populate('applicationId', 'status')
      .sort({ interviewDate: q.upcoming === 'true' ? 1 : -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Interview.countDocuments(filter),
  ]);

  sendSuccess(res, 200, items, { page, limit, total, totalPages: Math.ceil(total / limit) });
});

const create = asyncHandler(async (req, res) => {
  const application = await Application.findOne({ _id: req.body.applicationId, userId: req.user.id });
  if (!application) throw ApiError.notFound('Application not found');

  const interview = await Interview.create({ ...req.body, userId: req.user.id, companyId: application.companyId });

  // Scheduling an interview stops future follow-ups for this application
  // (PRD 5.9 rule 5) - bump the status unless it is already further along.
  bumpStatusForward(application, 'Interview Scheduled', `Round ${interview.round} scheduled`);
  stopFollowUpsIfNeeded(application, { reason: 'Interview scheduled' });
  await application.save();

  await logActivity({ userId: req.user.id, entityType: 'interview', entityId: interview._id, action: 'created', newValue: interview.toObject() });
  sendSuccess(res, 201, interview);
});

const getById = asyncHandler(async (req, res) => {
  const interview = await Interview.findOne({ _id: req.params.id, userId: req.user.id }).populate('companyId', 'name').populate('applicationId');
  if (!interview) throw ApiError.notFound('Interview not found');
  const questions = await InterviewQuestion.find({ userId: req.user.id, interviewId: interview._id }).sort({ createdAt: 1 }).lean();
  sendSuccess(res, 200, { interview, questions });
});

const update = asyncHandler(async (req, res) => {
  const interview = await Interview.findOne({ _id: req.params.id, userId: req.user.id });
  if (!interview) throw ApiError.notFound('Interview not found');
  Object.assign(interview, req.body);
  await interview.save();
  await logActivity({ userId: req.user.id, entityType: 'interview', entityId: interview._id, action: 'updated', newValue: interview.toObject() });
  sendSuccess(res, 200, interview);
});

const addQuestion = asyncHandler(async (req, res) => {
  const interview = await Interview.findOne({ _id: req.params.id, userId: req.user.id });
  if (!interview) throw ApiError.notFound('Interview not found');
  const question = await InterviewQuestion.create({ ...req.body, userId: req.user.id, interviewId: interview._id });
  sendSuccess(res, 201, question);
});

const updateQuestion = asyncHandler(async (req, res) => {
  const question = await InterviewQuestion.findOne({ _id: req.params.id, userId: req.user.id });
  if (!question) throw ApiError.notFound('Question not found');
  // originalAnswer is never overwritten by an "improved" edit - the PRD
  // requires the candidate's real answer to stay intact for comparison.
  const { originalAnswer, ...rest } = req.body;
  Object.assign(question, rest);
  if (originalAnswer !== undefined && !question.originalAnswer) question.originalAnswer = originalAnswer;
  await question.save();
  sendSuccess(res, 200, question);
});

module.exports = { list, create, getById, update, addQuestion, updateQuestion };
