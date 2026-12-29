const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { sendSuccess } = require('../utils/ApiResponse');
const Job = require('../models/Job');
const Company = require('../models/Company');
const Application = require('../models/Application');
const Recruiter = require('../models/Recruiter');
const { findDuplicateJob } = require('../services/duplicateService');
const { normalizeText } = require('../utils/normalize');
const { logActivity } = require('../services/activityLogService');

async function resolveCompanyId(userId, { companyId, companyName }) {
  if (companyId) return companyId;
  const normalizedName = normalizeText(companyName);
  let company = await Company.findOne({ userId, normalizedName });
  if (!company) {
    company = await Company.create({ userId, name: companyName.trim(), verificationStatus: 'unverified' });
  }
  return company._id;
}

const list = asyncHandler(async (req, res) => {
  const { page, limit, search } = req.pagination;
  const q = req.query;
  const includeArchived = q.includeArchived === 'true';
  const filter = { userId: req.user.id };
  if (!includeArchived) filter.archivedAt = null;
  if (q.companyId) filter.companyId = q.companyId;
  if (q.workMode) filter.workMode = q.workMode;
  if (q.source) filter.source = q.source;
  if (q.jobStatus) filter.jobStatus = q.jobStatus;
  if (q.jobState) filter.jobState = q.jobState;
  if (q.location) filter.location = { $regex: q.location.trim(), $options: 'i' };
  if (q.minMatchScore) filter.matchScore = { ...filter.matchScore, $gte: Number(q.minMatchScore) };
  if (q.maxMatchScore) filter.matchScore = { ...filter.matchScore, $lte: Number(q.maxMatchScore) };
  // region splits jobs by sourceCountry (set for AI-discovered jobs only; manually
  // added jobs have '' and so appear in neither the Indian nor the Foreign tab).
  if (q.region === 'in') filter.sourceCountry = 'in';
  else if (q.region === 'foreign') filter.sourceCountry = { $nin: ['', 'in'] };
  if (q.discoveredFrom || q.discoveredTo) {
    filter.discoveredAt = {};
    if (q.discoveredFrom) filter.discoveredAt.$gte = new Date(q.discoveredFrom);
    if (q.discoveredTo) filter.discoveredAt.$lte = new Date(q.discoveredTo);
  }
  if (search) filter.$text = { $search: search };
  else if (q.title) filter.title = { $regex: q.title.trim(), $options: 'i' };

  const [items, total] = await Promise.all([
    Job.find(filter).populate('companyId', 'name').sort({ discoveredAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Job.countDocuments(filter),
  ]);

  sendSuccess(res, 200, items, { page, limit, total, totalPages: Math.ceil(total / limit) });
});

const create = asyncHandler(async (req, res) => {
  const companyId = await resolveCompanyId(req.user.id, req.body);

  const duplicate = await findDuplicateJob({ userId: req.user.id, jobUrl: req.body.jobUrl, companyId, title: req.body.title });
  if (duplicate && !req.body.force) {
    throw ApiError.conflict('A matching job already exists for this company/URL.', { existing: duplicate });
  }

  const { companyName, force, ...rest } = req.body;
  const job = await Job.create({ ...rest, companyId, userId: req.user.id });
  await logActivity({ userId: req.user.id, entityType: 'job', entityId: job._id, action: 'created', newValue: job.toObject() });
  sendSuccess(res, 201, job);
});

const getById = asyncHandler(async (req, res) => {
  const job = await Job.findOne({ _id: req.params.id, userId: req.user.id }).populate('companyId');
  if (!job) throw ApiError.notFound('Job not found');

  const [application, recruiters] = await Promise.all([
    Application.findOne({ userId: req.user.id, jobId: job._id, archivedAt: null }).sort({ createdAt: -1 }).lean(),
    Recruiter.find({ userId: req.user.id, companyId: job.companyId._id, archivedAt: null }).lean(),
  ]);

  sendSuccess(res, 200, { job, application, recruiters });
});

const update = asyncHandler(async (req, res) => {
  const job = await Job.findOne({ _id: req.params.id, userId: req.user.id });
  if (!job) throw ApiError.notFound('Job not found');
  const oldValue = job.toObject();
  Object.assign(job, req.body);
  await job.save();
  await logActivity({ userId: req.user.id, entityType: 'job', entityId: job._id, action: 'updated', oldValue, newValue: job.toObject() });
  sendSuccess(res, 200, job);
});

const updateState = asyncHandler(async (req, res) => {
  const update = {};
  if (req.body.jobState) update.jobState = req.body.jobState;
  if (req.body.jobStatus) update.jobStatus = req.body.jobStatus;
  if (req.body.jobStatus) update.lastVerifiedAt = new Date();

  const job = await Job.findOneAndUpdate({ _id: req.params.id, userId: req.user.id }, update, { new: true });
  if (!job) throw ApiError.notFound('Job not found');
  await logActivity({ userId: req.user.id, entityType: 'job', entityId: job._id, action: 'state_changed', newValue: update });
  sendSuccess(res, 200, job);
});

const archive = asyncHandler(async (req, res) => {
  const job = await Job.findOneAndUpdate(
    { _id: req.params.id, userId: req.user.id },
    { archivedAt: new Date(), jobState: 'archived' },
    { new: true }
  );
  if (!job) throw ApiError.notFound('Job not found');
  await logActivity({ userId: req.user.id, entityType: 'job', entityId: job._id, action: 'archived' });
  sendSuccess(res, 200, job);
});

module.exports = { list, create, getById, update, updateState, archive };
