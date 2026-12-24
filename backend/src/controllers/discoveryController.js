const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { sendSuccess } = require('../utils/ApiResponse');
const Profile = require('../models/Profile');
const Job = require('../models/Job');
const Company = require('../models/Company');
const DiscoveryRun = require('../models/DiscoveryRun');
const jobDiscoveryService = require('../services/jobDiscoveryService');
const autoApplyService = require('../services/autoApplyService');
const adzuna = require('../services/jobProviders/adzuna');
const aiService = require('../services/aiService');

/**
 * Runs one full discovery-and-apply cycle for a user: find new jobs, score
 * them, then (subject to every safety gate in autoApplyService) apply to
 * the ones worth applying to. Always produces a DiscoveryRun record, even
 * on failure, so "what did the AI actually do" is never a mystery.
 */
async function runDiscoveryCycle(userId, triggeredBy) {
  const profile = await Profile.findOne({ userId });
  if (!profile) throw ApiError.badRequest('Create your profile first (Settings) before running job discovery.');

  const run = await DiscoveryRun.create({ userId, provider: 'adzuna', triggeredBy, status: 'running' });

  try {
    const { newJobs, counts } = await jobDiscoveryService.discoverJobs({ userId, profile, discoveryRunId: run._id });

    const companies = await Company.find({ _id: { $in: newJobs.map((j) => j.companyId) } }).lean();
    const companiesById = new Map(companies.map((c) => [String(c._id), c]));

    const applyCounts = await autoApplyService.runAutoApplyForJobs({ userId, profile, jobs: newJobs, companiesById });

    run.status = 'completed';
    run.completedAt = new Date();
    run.counts = {
      fetched: counts.fetched,
      newJobs: counts.newJobs,
      duplicates: counts.duplicates,
      matched: newJobs.filter((j) => j.matchScore != null && j.matchScore >= (profile.automation?.matchScoreThreshold ?? 70)).length,
      applied: applyCounts.applied,
      blockedNoEmail: applyCounts.blockedNoEmail,
      skippedLowMatch: applyCounts.skippedLowMatch,
      skippedCapReached: applyCounts.skippedCapReached,
      failed: applyCounts.failed,
    };
    await run.save();
    return run;
  } catch (err) {
    run.status = 'failed';
    run.completedAt = new Date();
    run.error = err.message;
    await run.save();
    throw err;
  }
}

const runNow = asyncHandler(async (req, res) => {
  const run = await runDiscoveryCycle(req.user.id, 'manual');
  sendSuccess(res, 200, run);
});

const listRuns = asyncHandler(async (req, res) => {
  const { page, limit } = req.pagination;
  const filter = { userId: req.user.id };
  const [items, total] = await Promise.all([
    DiscoveryRun.find(filter).sort({ startedAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    DiscoveryRun.countDocuments(filter),
  ]);
  sendSuccess(res, 200, items, { page, limit, total, totalPages: Math.ceil(total / limit) });
});

const getConfig = asyncHandler(async (req, res) => {
  sendSuccess(res, 200, {
    jobProviderConfigured: adzuna.isConfigured(),
    aiConfigured: aiService.isConfigured(),
  });
});

const listDiscoveredJobs = asyncHandler(async (req, res) => {
  const { page, limit } = req.pagination;
  const filter = { userId: req.user.id, discoveredBy: 'ai_auto', archivedAt: null };
  if (req.query.autoApplyStatus) filter.autoApplyStatus = req.query.autoApplyStatus;
  const [items, total] = await Promise.all([
    Job.find(filter).populate('companyId', 'name').sort({ discoveredAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Job.countDocuments(filter),
  ]);
  sendSuccess(res, 200, items, { page, limit, total, totalPages: Math.ceil(total / limit) });
});

module.exports = { runNow, listRuns, getConfig, listDiscoveredJobs, runDiscoveryCycle };
