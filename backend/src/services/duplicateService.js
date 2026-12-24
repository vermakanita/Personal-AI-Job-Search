const Job = require('../models/Job');
const Application = require('../models/Application');
const { normalizeJobUrl, normalizeText } = require('../utils/normalize');

/**
 * Finds an existing, non-archived job that is almost certainly the same
 * posting: same normalized URL, or (when no URL is given) same company +
 * normalized title. Used before creating a job so discovery never creates
 * silent duplicates (PRD 5.2 rule 4, 5.3 duplicate prevention).
 */
async function findDuplicateJob({ userId, jobUrl, companyId, title }) {
  const normalizedUrl = normalizeJobUrl(jobUrl);
  if (normalizedUrl) {
    const byUrl = await Job.findOne({ userId, normalizedJobUrl: normalizedUrl, archivedAt: null });
    if (byUrl) return byUrl;
  }
  if (companyId && title) {
    const byTitle = await Job.findOne({
      userId,
      companyId,
      normalizedTitle: normalizeText(title),
      archivedAt: null,
    });
    if (byTitle) return byTitle;
  }
  return null;
}

/**
 * Finds an existing application for the same profile+job that is not
 * closed/withdrawn/rejected/blocked - i.e. still "live" - so a second
 * create call does not silently duplicate an in-flight application
 * (PRD 5.6 duplicate prevention, rule 5.1 "no duplicate applications").
 */
async function findActiveDuplicateApplication({ userId, profileId, jobId }) {
  return Application.findOne({
    userId,
    profileId,
    jobId,
    archivedAt: null,
  }).sort({ createdAt: -1 });
}

module.exports = { findDuplicateJob, findActiveDuplicateApplication };
