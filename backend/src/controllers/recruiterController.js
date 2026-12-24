const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { sendSuccess } = require('../utils/ApiResponse');
const Recruiter = require('../models/Recruiter');
const Application = require('../models/Application');
const EmailLog = require('../models/EmailLog');
const { logActivity } = require('../services/activityLogService');

// Never let a client-supplied verificationStatus of "verified" through
// without evidence (PRD 5.5: "Never mark an email verified unless there is
// evidence.") - require a sourceUrl or a note explaining how it was verified.
function assertVerificationEvidence(body) {
  if (body.verificationStatus === 'verified' && !body.sourceUrl && !body.notes) {
    throw ApiError.badRequest('Mark a contact verified only with evidence: provide a sourceUrl or a note.');
  }
}

const list = asyncHandler(async (req, res) => {
  const { page, limit, search } = req.pagination;
  const includeArchived = req.query.includeArchived === 'true';
  const filter = { userId: req.user.id };
  if (!includeArchived) filter.archivedAt = null;
  if (req.query.companyId) filter.companyId = req.query.companyId;
  if (search) {
    filter.$or = [
      { name: { $regex: search.trim(), $options: 'i' } },
      { email: { $regex: search.trim(), $options: 'i' } },
    ];
  }

  const [items, total] = await Promise.all([
    Recruiter.find(filter).populate('companyId', 'name').sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Recruiter.countDocuments(filter),
  ]);

  sendSuccess(res, 200, items, { page, limit, total, totalPages: Math.ceil(total / limit) });
});

const create = asyncHandler(async (req, res) => {
  assertVerificationEvidence(req.body);
  const recruiter = await Recruiter.create({ ...req.body, userId: req.user.id });
  await logActivity({ userId: req.user.id, entityType: 'recruiter', entityId: recruiter._id, action: 'created', newValue: recruiter.toObject() });
  sendSuccess(res, 201, recruiter);
});

const getById = asyncHandler(async (req, res) => {
  const recruiter = await Recruiter.findOne({ _id: req.params.id, userId: req.user.id }).populate('companyId', 'name');
  if (!recruiter) throw ApiError.notFound('Recruiter not found');

  const [applications, emails] = await Promise.all([
    Application.find({ userId: req.user.id, recruiterIds: recruiter._id }).populate('jobId', 'title').lean(),
    EmailLog.find({ userId: req.user.id, recruiterId: recruiter._id }).sort({ createdAt: -1 }).lean(),
  ]);

  sendSuccess(res, 200, { recruiter, applications, emails });
});

const update = asyncHandler(async (req, res) => {
  assertVerificationEvidence(req.body);
  const recruiter = await Recruiter.findOne({ _id: req.params.id, userId: req.user.id });
  if (!recruiter) throw ApiError.notFound('Recruiter not found');
  const oldValue = recruiter.toObject();
  Object.assign(recruiter, req.body);
  await recruiter.save();
  await logActivity({ userId: req.user.id, entityType: 'recruiter', entityId: recruiter._id, action: 'updated', oldValue, newValue: recruiter.toObject() });
  sendSuccess(res, 200, recruiter);
});

module.exports = { list, create, getById, update };
