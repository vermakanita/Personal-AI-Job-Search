// Finds a genuine HR/recruiter email for a job, or honestly reports none
// was found - never guesses one from a naming pattern (PRD non-negotiable
// rule: "Do not guess email addresses from naming patterns").
const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;

// Generic addresses that belong to the job board/ATS itself, not the hiring
// company - matching one of these would misattribute the source as the real
// recruiter when it is not.
const GENERIC_DOMAIN_DENYLIST = ['adzuna.com', 'indeed.com', 'linkedin.com', 'naukri.com', 'glassdoor.com', 'ziprecruiter.com'];

function extractCandidateEmails(text) {
  if (!text) return [];
  const matches = text.match(EMAIL_REGEX) || [];
  const unique = [...new Set(matches.map((m) => m.toLowerCase()))];
  return unique.filter((email) => !GENERIC_DOMAIN_DENYLIST.some((domain) => email.endsWith(`@${domain}`) || email.includes(`.${domain}`)));
}

/** Step 1: look for a real contact email the poster actually wrote in the description. */
function findInDescription(description) {
  const candidates = extractCandidateEmails(description);
  if (candidates.length === 0) return null;
  return { email: candidates[0], source: 'job_description' };
}

/**
 * Step 2: if the company already has a known official site/career page on
 * file (never guessed - only ever set by the user or a prior verified
 * source), fetch its public contact/careers page and look for an email
 * there. A single, timed-out, best-effort fetch - never a crawl.
 */
async function findOnCareerPage(careerPageUrl) {
  if (!careerPageUrl) return null;
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(careerPageUrl, { signal: controller.signal, headers: { 'User-Agent': 'PersonalJobSearchAssistant/1.0 (contact lookup)' } });
    clearTimeout(timeout);
    if (!res.ok) return null;
    const html = await res.text();
    const candidates = extractCandidateEmails(html);
    if (candidates.length === 0) return null;
    return { email: candidates[0], source: 'company_career_page' };
  } catch {
    return null; // network error, timeout, blocked by robots/firewall - just means "not found", not a crash
  }
}

/**
 * @returns {{ email: string, source: 'job_description'|'company_career_page' } | null}
 */
async function discoverHrEmail({ description, company }) {
  const fromDescription = findInDescription(description);
  if (fromDescription) return fromDescription;

  const fromCareerPage = await findOnCareerPage(company?.careerPage || company?.website);
  if (fromCareerPage) return fromCareerPage;

  return null;
}

module.exports = { discoverHrEmail, extractCandidateEmails };
