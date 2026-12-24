const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { sendSuccess } = require('../utils/ApiResponse');
const Company = require('../models/Company');
const Job = require('../models/Job');
const Recruiter = require('../models/Recruiter');
const Application = require('../models/Application');
const Interview = require('../models/Interview');
const { normalizeText } = require('../utils/normalize');
const { logActivity } = require('../services/activityLogService');

const list = asyncHandler(async (req, res) => {
  const { page, limit, search } = req.pagination;
  const includeArchived = req.query.includeArchived === 'true';
  const filter = { userId: req.user.id };
  if (!includeArchived) filter.archivedAt = null;
  if (search) filter.name = { $regex: search.trim(), $options: 'i' };

  const [items, total] = await Promise.all([
    Company.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Company.countDocuments(filter),
  ]);

  sendSuccess(res, 200, items, { page, limit, total, totalPages: Math.ceil(total / limit) });
});

const create = asyncHandler(async (req, res) => {
  const normalizedName = normalizeText(req.body.name);
  const existing = await Company.findOne({ userId: req.user.id, normalizedName });

  if (existing && !req.body.force) {
    throw ApiError.conflict('A company with this name already exists.', { existing });
  }
  if (existing && req.body.force) {
    return sendSuccess(res, 200, existing);
  }

  const company = await Company.create({ ...req.body, userId: req.user.id });
  await logActivity({ userId: req.user.id, entityType: 'company', entityId: company._id, action: 'created', newValue: company.toObject() });
  sendSuccess(res, 201, company);
});

const getById = asyncHandler(async (req, res) => {
  const company = await Company.findOne({ _id: req.params.id, userId: req.user.id });
  if (!company) throw ApiError.notFound('Company not found');

  const [jobs, recruiters, applications, interviews] = await Promise.all([
    Job.find({ userId: req.user.id, companyId: company._id }).sort({ discoveredAt: -1 }).lean(),
    Recruiter.find({ userId: req.user.id, companyId: company._id, archivedAt: null }).lean(),
    Application.find({ userId: req.user.id, companyId: company._id }).populate('jobId', 'title').sort({ createdAt: -1 }).lean(),
    Interview.find({ userId: req.user.id, companyId: company._id }).sort({ interviewDate: -1 }).lean(),
  ]);

  sendSuccess(res, 200, { company, jobs, recruiters, applications, interviews });
});

const update = asyncHandler(async (req, res) => {
  const company = await Company.findOne({ _id: req.params.id, userId: req.user.id });
  if (!company) throw ApiError.notFound('Company not found');

  if (req.body.name) {
    const normalizedName = normalizeText(req.body.name);
    const conflict = await Company.findOne({ userId: req.user.id, normalizedName, _id: { $ne: company._id } });
    if (conflict) throw ApiError.conflict('Another company with this name already exists.', { existing: conflict });
  }

  const oldValue = company.toObject();
  Object.assign(company, req.body);
  await company.save();
  await logActivity({ userId: req.user.id, entityType: 'company', entityId: company._id, action: 'updated', oldValue, newValue: company.toObject() });
  sendSuccess(res, 200, company);
});

const archive = asyncHandler(async (req, res) => {
  const company = await Company.findOneAndUpdate(
    { _id: req.params.id, userId: req.user.id },
    { archivedAt: new Date() },
    { new: true }
  );
  if (!company) throw ApiError.notFound('Company not found');
  await logActivity({ userId: req.user.id, entityType: 'company', entityId: company._id, action: 'archived' });
  sendSuccess(res, 200, company);
});

module.exports = { list, create, getById, update, archive };
