const path = require('path');
const fs = require('fs');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { sendSuccess } = require('../utils/ApiResponse');
const Resume = require('../models/Resume');
const Profile = require('../models/Profile');
const env = require('../config/env');
const { extractText } = require('../utils/resumeTextExtractor');

const list = asyncHandler(async (req, res) => {
  const profile = await Profile.findOne({ userId: req.user.id });
  if (!profile) return sendSuccess(res, 200, []);
  const items = await Resume.find({ userId: req.user.id, profileId: profile._id, archivedAt: null }).sort({ createdAt: -1 }).lean();
  sendSuccess(res, 200, items);
});

const create = asyncHandler(async (req, res) => {
  if (!req.file) throw ApiError.badRequest('A resume file (PDF or DOCX) is required.');

  const profile = await Profile.findOne({ userId: req.user.id });
  if (!profile) {
    fs.unlink(req.file.path, () => {});
    throw ApiError.badRequest('Create your profile first (Settings) before uploading a resume.');
  }

  const existingCount = await Resume.countDocuments({ userId: req.user.id, profileId: profile._id });
  // Store with forward slashes regardless of OS, so the reference is portable
  // between a Windows dev machine and a Linux production host.
  const relativePath = path.relative(path.resolve(env.UPLOAD_DIR), req.file.path).split(path.sep).join('/');

  const resume = await Resume.create({
    userId: req.user.id,
    profileId: profile._id,
    name: req.body.name || req.file.originalname,
    secureFileReference: relativePath,
    originalFileName: req.file.originalname,
    fileType: req.file.mimetype,
    fileSizeBytes: req.file.size,
    version: existingCount + 1,
    isPrimary: req.body.isPrimary === true || existingCount === 0,
  });

  if (resume.isPrimary) {
    await Resume.updateMany({ userId: req.user.id, profileId: profile._id, _id: { $ne: resume._id } }, { isPrimary: false });
  }

  // Best-effort: AI resume tailoring (and quick-apply) need the real resume
  // text, but a parsing failure on an odd file should never fail the upload
  // itself - it just means tailoring won't have content to work from yet.
  try {
    resume.extractedText = await extractText(req.file.path, req.file.mimetype);
    await resume.save();
  } catch (err) {
    console.error('[resume] text extraction failed:', err.message);
  }

  sendSuccess(res, 201, resume);
});

const update = asyncHandler(async (req, res) => {
  const resume = await Resume.findOne({ _id: req.params.id, userId: req.user.id });
  if (!resume) throw ApiError.notFound('Resume not found');

  Object.assign(resume, req.body);
  await resume.save();

  if (resume.isPrimary) {
    await Resume.updateMany({ userId: req.user.id, profileId: resume.profileId, _id: { $ne: resume._id } }, { isPrimary: false });
  }

  sendSuccess(res, 200, resume);
});

const getFile = asyncHandler(async (req, res) => {
  const resume = await Resume.findOne({ _id: req.params.id, userId: req.user.id });
  if (!resume) throw ApiError.notFound('Resume not found');

  const absolutePath = path.join(path.resolve(env.UPLOAD_DIR), resume.secureFileReference);
  if (!absolutePath.startsWith(path.resolve(env.UPLOAD_DIR))) throw ApiError.forbidden();
  if (!fs.existsSync(absolutePath)) throw ApiError.notFound('Stored file is missing.');

  res.download(absolutePath, resume.originalFileName);
});

// Resume-JD matching and AI-tailored rewrites are Phase 3 features (PRD
// section 13). Returning success here would claim an integration that does
// not exist yet - so this is an honest "not built yet" response instead.
const analyze = asyncHandler(async () => {
  throw new ApiError(501, 'AI resume analysis is a Phase 3 feature and is not implemented yet.');
});

module.exports = { list, create, update, getFile, analyze };
