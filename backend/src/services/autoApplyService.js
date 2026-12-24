const Application = require('../models/Application');
const Recruiter = require('../models/Recruiter');
const hrEmailDiscoveryService = require('./hrEmailDiscoveryService');
const aiEmailDraftService = require('./aiEmailDraftService');
const aiService = require('./aiService');
const emailSendService = require('./emailSendService');
const { findActiveDuplicateApplication } = require('./duplicateService');
const { logActivity } = require('./activityLogService');

function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

async function countAutoAppliedToday(userId) {
  return Application.countDocuments({ userId, source: 'ai_auto', createdAt: { $gte: startOfToday() } });
}

async function findOrCreateRecruiterFromDiscovery({ userId, companyId, hrEmail, source, evidenceUrl }) {
  const existing = await Recruiter.findOne({ userId, companyId, normalizedEmail: hrEmail.trim().toLowerCase() });
  if (existing) return existing;
  return Recruiter.create({
    userId,
    companyId,
    name: 'HR / Recruiter (auto-discovered)',
    email: hrEmail,
    // Found on the company's own official page is real evidence; an email
    // merely printed in a job posting's text is still unverified until a
    // reply confirms it (PRD: never mark verified without evidence).
    verificationStatus: source === 'company_career_page' ? 'verified' : 'unverified',
    sourceUrl: evidenceUrl || '',
    notes: `Auto-discovered via ${source === 'company_career_page' ? "the company's official career page" : 'the job posting text'}.`,
  });
}

/**
 * For one newly discovered job: find a genuine HR email, and if found (and
 * automation is on, under the daily cap, not a duplicate, and AI drafting is
 * available to personalize it), actually send the application through
 * Gmail. Every outcome - including every reason NOT to send - is recorded
 * on the job itself (PRD non-negotiable: never claim an application was
 * submitted that was not).
 */
async function processJobForAutoApply({ userId, profile, job, company, dailyCap, matchScoreThreshold, automationEnabled }) {
  if (job.matchScore == null || job.matchScore < matchScoreThreshold) {
    job.autoApplyStatus = 'skipped_low_match';
    job.autoApplyReason = `Match score ${job.matchScore ?? 'unscored'} is below your threshold of ${matchScoreThreshold}.`;
    await job.save();
    return;
  }

  const duplicateApp = await findActiveDuplicateApplication({ userId, profileId: profile._id, jobId: job._id });
  if (duplicateApp) {
    job.autoApplyStatus = 'skipped_duplicate';
    job.autoApplyReason = 'An application already exists for this job.';
    await job.save();
    return;
  }

  const discovered = await hrEmailDiscoveryService.discoverHrEmail({ description: job.description, company });
  if (!discovered) {
    job.autoApplyStatus = 'blocked_no_email';
    job.hrEmailSource = 'none';
    job.autoApplyReason = 'No genuine HR/recruiter email could be found in the job posting or the company\'s official career page. Review this job manually.';
    await job.save();
    return;
  }
  job.hrEmail = discovered.email;
  job.hrEmailSource = discovered.source;

  if (!automationEnabled) {
    job.autoApplyStatus = 'not_attempted';
    job.autoApplyReason = 'A genuine HR email was found, but automatic sending is turned off in Settings.';
    await job.save();
    return;
  }

  if (!aiService.isConfigured()) {
    job.autoApplyStatus = 'not_attempted';
    job.autoApplyReason = 'A genuine HR email was found, but AI email drafting is not configured (AI_API_KEY missing), so no personalized email could be generated.';
    await job.save();
    return;
  }

  const alreadySentToday = await countAutoAppliedToday(userId);
  if (alreadySentToday >= dailyCap) {
    job.autoApplyStatus = 'skipped_cap_reached';
    job.autoApplyReason = `Daily auto-apply cap of ${dailyCap} already reached for today.`;
    await job.save();
    return;
  }

  const recruiter = await findOrCreateRecruiterFromDiscovery({
    userId,
    companyId: company._id,
    hrEmail: discovered.email,
    source: discovered.source,
    evidenceUrl: discovered.source === 'company_career_page' ? company.careerPage || company.website : job.jobUrl,
  });

  const application = await Application.create({
    userId,
    profileId: profile._id,
    jobId: job._id,
    companyId: company._id,
    recruiterIds: [recruiter._id],
    status: 'Draft',
    statusHistory: [{ status: 'Draft', note: 'Created by automated job discovery & apply.', changedAt: new Date() }],
    applicationMethod: 'email',
    source: 'ai_auto',
  });

  let draft;
  try {
    draft = await aiEmailDraftService.draftEmail({ profile, job, company, recruiter, kind: 'application' });
  } catch (err) {
    job.autoApplyStatus = 'failed';
    job.autoApplyReason = `AI drafting failed: ${err.message}`;
    await job.save();
    return;
  }

  const emailLog = await emailSendService.sendOrRecordEmail({
    userId,
    application,
    recruiterId: recruiter._id,
    to: discovered.email,
    subject: draft.subject,
    body: draft.body,
    emailType: 'application',
  });

  application.status = emailLog.status === 'sent' ? 'Email Sent' : 'Draft';
  application.statusHistory.push({ status: application.status, note: emailLog.status === 'sent' ? 'Sent automatically.' : `Send failed: ${emailLog.failureReason}`, changedAt: new Date() });
  if (emailLog.status === 'sent') application.appliedAt = new Date();
  await application.save();

  // Creating/sending an application marks the job as applied, same as the
  // manual flow, so Jobs/Dashboard stay consistent either way.
  job.jobState = 'applied';
  job.autoApplyStatus = emailLog.status === 'sent' ? 'applied' : 'failed';
  job.autoApplyReason = emailLog.status === 'sent' ? '' : emailLog.failureReason;
  await job.save();

  await logActivity({
    userId,
    profileId: profile._id,
    entityType: 'job',
    entityId: job._id,
    action: emailLog.status === 'sent' ? 'auto_applied' : 'auto_apply_failed',
    source: 'ai',
    newValue: { applicationId: application._id, recruiterEmail: discovered.email, emailSource: discovered.source },
  });
}

/** Runs auto-apply over a batch of newly discovered jobs, highest match score first. */
async function runAutoApplyForJobs({ userId, profile, jobs, companiesById }) {
  const dailyCap = profile.automation?.dailySendCap ?? 10;
  const matchScoreThreshold = profile.automation?.matchScoreThreshold ?? 70;
  const automationEnabled = Boolean(profile.automation?.enabled);

  const sorted = [...jobs].sort((a, b) => (b.matchScore ?? -1) - (a.matchScore ?? -1));
  const counts = { applied: 0, blockedNoEmail: 0, skippedLowMatch: 0, skippedCapReached: 0, failed: 0 };

  for (const job of sorted) {
    const company = companiesById.get(String(job.companyId));
    await processJobForAutoApply({ userId, profile, job, company, dailyCap, matchScoreThreshold, automationEnabled });
    if (job.autoApplyStatus === 'applied') counts.applied += 1;
    else if (job.autoApplyStatus === 'blocked_no_email') counts.blockedNoEmail += 1;
    else if (job.autoApplyStatus === 'skipped_low_match') counts.skippedLowMatch += 1;
    else if (job.autoApplyStatus === 'skipped_cap_reached') counts.skippedCapReached += 1;
    else if (job.autoApplyStatus === 'failed') counts.failed += 1;
  }

  return counts;
}

module.exports = { runAutoApplyForJobs, processJobForAutoApply, countAutoAppliedToday };
