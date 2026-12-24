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

/**
 * Searches every configured country (default: all 19 Adzuna supports) for
 * the profile's primary target role, saves genuinely new jobs (never a
 * silent duplicate - same rule as manual entry), and scores each with AI.
 * Deliberately one keyword, not several: one call per country already adds
 * up across a worldwide run, and staying within the free ~1,000 calls/month
 * quota matters more than searching every synonym every time.
 *
 * @returns {{ newJobs: object[], counts: { fetched, newJobs, duplicates } }}
 */
async function discoverJobs({ userId, profile, discoveryRunId, maxResultsPerQueryPerCountry = 10 }) {
  const keyword = (profile.targetRoles && profile.targetRoles[0]) || 'Software Developer';

  const counts = { fetched: 0, newJobs: 0, duplicates: 0 };
  const newJobs = [];

  const results = await adzuna.searchJobsWorldwide({ keywords: keyword, resultsPerPage: maxResultsPerQueryPerCountry });
  counts.fetched = results.length;

  for (const result of results) {
    const company = await findOrCreateCompany(userId, result.companyName);
    const duplicate = await findDuplicateJob({ userId, jobUrl: result.jobUrl, companyId: company._id, title: result.title });
    if (duplicate) {
      counts.duplicates += 1;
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

    const match = await aiJobMatchService.matchJob({ profile, job: { title: job.title, companyName: company.name, location: job.location, description: job.description } });
    job.matchScore = match.matchScore;
    job.matchExplanation = match.explanation;
    job.matchingSkills = match.matchingSkills;
    job.missingSkills = match.missingSkills;
    await job.save();

    counts.newJobs += 1;
    newJobs.push(job);
  }

  return { newJobs, counts };
}

module.exports = { discoverJobs };
