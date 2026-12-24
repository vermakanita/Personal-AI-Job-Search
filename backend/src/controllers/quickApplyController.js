const fs = require('fs');
const path = require('path');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { sendSuccess } = require('../utils/ApiResponse');
const Profile = require('../models/Profile');
const Company = require('../models/Company');
const Job = require('../models/Job');
const Recruiter = require('../models/Recruiter');
const Application = require('../models/Application');
const Resume = require('../models/Resume');
const env = require('../config/env');
const { normalizeText } = require('../utils/normalize');
const { findDuplicateJob, findActiveDuplicateApplication } = require('../services/duplicateService');
const aiService = require('../services/aiService');
const resumeTailorService = require('../services/resumeTailorService');
const { generateResumePdf } = require('../utils/resumePdfGenerator');
const aiEmailDraftService = require('../services/aiEmailDraftService');
const emailSendService = require('../services/emailSendService');
const { logActivity } = require('../services/activityLogService');

async function findOrCreateCompany(userId, name) {
  const normalizedName = normalizeText(name);
  let company = await Company.findOne({ userId, normalizedName });
  if (!company) {
    company = await Company.create({ userId, name: name.trim(), verificationStatus: 'unverified' });
  }
  return company;
}

/** Reuses a recruiter already on file for this company+email, instead of creating a duplicate contact every time. */
async function findOrCreateRecruiter({ userId, companyId, email }) {
  const existing = await Recruiter.findOne({ userId, companyId, normalizedEmail: email.trim().toLowerCase() });
  if (existing) return existing;
  return Recruiter.create({
    userId,
    companyId,
    name: 'HR / Recruiter',
    email,
    verificationStatus: 'unverified',
    notes: 'Entered manually via Quick Apply.',
  });
}

/**
 * One-shot "paste a job + an HR email" flow: tailors the candidate's real,
 * already-uploaded resume to this specific job (never inventing experience
 * it doesn't already contain), drafts a personalized application email, and
 * sends both through the connected Gmail account. Every precondition is
 * checked up front, before any record is created, so a missing resume or
 * unconfigured AI never leaves a half-created Job/Application behind.
 */
const submit = asyncHandler(async (req, res) => {
  const { jobTitle, companyName, jobDescription, jobUrl, hrEmail, resumeId, force } = req.body;

  const profile = await Profile.findOne({ userId: req.user.id });
  if (!profile) throw ApiError.badRequest('Create your profile first (Settings) before using Quick Apply.');

  const resume = resumeId
    ? await Resume.findOne({ _id: resumeId, userId: req.user.id, archivedAt: null })
    : await Resume.findOne({ userId: req.user.id, profileId: profile._id, isPrimary: true, archivedAt: null });
  if (!resume) throw ApiError.badRequest('Upload a resume first (Resumes page) before using Quick Apply.');
  if (!resume.extractedText?.trim()) {
    throw ApiError.badRequest('This resume has no extracted text yet - re-upload it as a PDF or DOCX so it can be read.');
  }

  aiService.assertConfigured('Quick Apply requires AI_PROVIDER (anthropic or gemini) and AI_API_KEY to be configured (see README) - it drives both resume tailoring and email drafting.');

  const company = await findOrCreateCompany(req.user.id, companyName);

  const duplicateJob = await findDuplicateJob({ userId: req.user.id, jobUrl, companyId: company._id, title: jobTitle });
  if (duplicateJob && !force) {
    throw ApiError.conflict('A matching job already exists for this company/title. Resubmit with force to continue anyway.', { existing: duplicateJob });
  }

  const job = await Job.create({
    userId: req.user.id,
    companyId: company._id,
    title: jobTitle,
    description: jobDescription,
    jobUrl: jobUrl || '',
    source: jobUrl ? 'manual_link' : 'other',
    jobStatus: 'active',
    jobState: 'discovered',
    discoveredBy: 'manual',
    lastVerifiedAt: new Date(),
  });

  const duplicateApplication = await findActiveDuplicateApplication({ userId: req.user.id, profileId: profile._id, jobId: job._id });
  if (duplicateApplication && !force) {
    throw ApiError.conflict('An active application already exists for this job. Resubmit with force to apply again.', { existing: duplicateApplication });
  }

  const recruiter = await findOrCreateRecruiter({ userId: req.user.id, companyId: company._id, email: hrEmail });

  const application = await Application.create({
    userId: req.user.id,
    profileId: profile._id,
    jobId: job._id,
    companyId: company._id,
    recruiterIds: [recruiter._id],
    status: 'Draft',
    statusHistory: [{ status: 'Draft', note: 'Created via Quick Apply.', changedAt: new Date() }],
    applicationMethod: 'email',
    source: 'quick_apply',
  });

  try {
    const tailored = await resumeTailorService.tailorResume({
      resumeText: resume.extractedText,
      profile,
      jobTitle: job.title,
      companyName: company.name,
      jobDescription,
    });
    const pdfBuffer = await generateResumePdf(tailored);

    const resumeDir = path.join(path.resolve(env.UPLOAD_DIR), 'resumes');
    fs.mkdirSync(resumeDir, { recursive: true });
    const fileName = `${req.user.id}-${Date.now()}-tailored.pdf`;
    fs.writeFileSync(path.join(resumeDir, fileName), pdfBuffer);

    const existingCount = await Resume.countDocuments({ userId: req.user.id, profileId: profile._id });
    const tailoredSummaryText = [tailored.summary, tailored.skills.join(', '), ...(tailored.experience || []).flatMap((e) => e.bullets || [])].filter(Boolean).join('\n');
    const tailoredResume = await Resume.create({
      userId: req.user.id,
      profileId: profile._id,
      name: `Tailored - ${job.title} at ${company.name}`,
      secureFileReference: `resumes/${fileName}`,
      originalFileName: `${job.title.replace(/[^a-z0-9]+/gi, '_')}_Resume.pdf`,
      fileType: 'application/pdf',
      fileSizeBytes: pdfBuffer.length,
      version: existingCount + 1,
      extractedText: tailoredSummaryText,
      isPrimary: false,
    });

    application.resumeId = tailoredResume._id;
    await application.save();

    const draft = await aiEmailDraftService.draftEmail({ profile, job, company, recruiter, kind: 'application' });

    const emailLog = await emailSendService.sendOrRecordEmail({
      userId: req.user.id,
      application,
      recruiterId: recruiter._id,
      to: recruiter.email,
      subject: draft.subject,
      body: draft.body,
      emailType: 'application',
      attachments: [{ filename: tailoredResume.originalFileName, mimeType: 'application/pdf', content: pdfBuffer }],
    });

    application.status = emailLog.status === 'sent' ? 'Applied' : 'Draft';
    application.statusHistory.push({
      status: application.status,
      note: emailLog.status === 'sent' ? 'Sent via Quick Apply.' : `Send failed: ${emailLog.failureReason}`,
      changedAt: new Date(),
    });
    if (emailLog.status === 'sent') application.appliedAt = new Date();
    await application.save();

    if (emailLog.status === 'sent') {
      job.jobState = 'applied';
      await job.save();
    }

    await logActivity({
      userId: req.user.id,
      profileId: profile._id,
      entityType: 'application',
      entityId: application._id,
      action: emailLog.status === 'sent' ? 'quick_applied' : 'quick_apply_failed',
      source: 'ai',
      newValue: { jobTitle: job.title, companyName: company.name, hrEmail: recruiter.email, status: emailLog.status },
    });

    sendSuccess(res, 201, {
      application,
      job,
      company,
      recruiter,
      tailoredResume,
      draft: { subject: draft.subject, body: draft.body, missingInfo: draft.missingInfo },
      emailLog,
    });
  } catch (err) {
    application.statusHistory.push({ status: application.status, note: `Quick Apply failed: ${err.message}`, changedAt: new Date() });
    await application.save();
    await logActivity({
      userId: req.user.id,
      profileId: profile._id,
      entityType: 'application',
      entityId: application._id,
      action: 'quick_apply_failed',
      source: 'ai',
      newValue: { error: err.message },
    });
    throw err;
  }
});

module.exports = { submit };
