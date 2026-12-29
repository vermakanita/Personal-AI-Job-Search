const Company = require('../models/Company');
const Job = require('../models/Job');
const adzuna = require('./jobProviders/adzuna');
const aiJobMatchService = require('./aiJobMatchService');
const { findDuplicateJob } = require('./duplicateService');
const { normalizeText } = require('../utils/normalize');

async function findOrCreateCompany(userId, name) {
  const normalizedName = normalizeText(name);
  let company = await Company.findOne({ userId, normalizedName });
  if (!company) {
    company = await Company.create({ userId, name: name.trim(), verificationStatus: 'unverified', notes: 'Created by automated job discovery.' });
  }
  return company;
}

async function scoreJob({ profile, job, companyName }) {
  const match = await aiJobMatchService.matchJob({ profile, job: { title: job.title, companyName, location: job.location, description: job.description } });
  job.matchScore = match.matchScore;
  job.matchExplanation = match.explanation;
  job.matchingSkills = match.matchingSkills;
  job.missingSkills = match.missingSkills;
  await job.save();
}

/**
 * Searches every configured country for each of the profile's target roles,
 * saves genuinely new jobs (never a silent duplicate - same rule as manual
 * entry), and scores each with AI. Costs roles x countries Adzuna calls per
 * run, against a free quota of ~1,000 calls/month.
 *
 * @returns {{ jobsToProcess: object[], counts: { fetched, newJobs, duplicates } }}
 * jobsToProcess is the new jobs plus known ones that only now got a score.
 */
async function discoverJobs({ userId, profile, discoveryRunId, maxResultsPerQueryPerCountry = 10 }) {
  const savedRoles = (profile.targetRoles || []).filter(Boolean);
  const keywords = savedRoles.length ? savedRoles : ['Software Developer'];

  const counts = { fetched: 0, newJobs: 0, duplicates: 0 };
  const jobsToProcess = [];

  const results = [];
  for (const keyword of keywords) {
    results.push(...(await adzuna.searchJobsWorldwide({ keywords: keyword, resultsPerPage: maxResultsPerQueryPerCountry })));
  }
  counts.fetched = results.length;

  for (const result of results) {
    const company = await findOrCreateCompany(userId, result.companyName);
    const duplicate = await findDuplicateJob({ userId, jobUrl: result.jobUrl, companyId: company._id, title: result.title });
    if (duplicate) {
      counts.duplicates += 1;
      const needsScore = duplicate.discoveredBy === 'ai_auto' && duplicate.jobState === 'discovered' && duplicate.matchScore == null;
      if (needsScore && String(duplicate.discoveryRunId) !== String(discoveryRunId)) {
        await scoreJob({ profile, job: duplicate, companyName: company.name });
        if (duplicate.matchScore != null) jobsToProcess.push(duplicate);
      }
      continue;
    }

    const job = await Job.create({
      userId,
      companyId: company._id,
      title: result.title,
      description: result.description,
      location: result.location,
      salaryMin: result.salaryMin,
      salaryMax: result.salaryMax,
      jobUrl: result.jobUrl,
      source: 'job_board',
      sourceJobId: result.sourceJobId,
      sourceCountry: result.country,
      jobStatus: 'active',
      jobState: 'discovered',
      discoveredBy: 'ai_auto',
      discoveryRunId,
      lastVerifiedAt: new Date(),
    });

    await scoreJob({ profile, job, companyName: company.name });

    counts.newJobs += 1;
    jobsToProcess.push(job);
  }

  return { jobsToProcess, counts };
}

module.exports = { discoverJobs };
