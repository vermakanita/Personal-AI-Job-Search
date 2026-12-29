const aiService = require('./aiService');

const RULES = `Rules:
- Use ONLY information literally present/visible in the job post below. Never invent, guess, or infer a
  company name, job title, or email that isn't actually there.
- jobDescription should be the full relevant posting text (responsibilities/requirements), transcribed
  as written, not summarized away.
- hrEmail must be an actual recruiter/HR/contact email address found in the post. If none is present,
  set hrEmail to "" (empty string) - never guess one from a company name or domain.
- jobUrl: an application/posting URL if one appears, else "".
- If jobTitle or companyName truly cannot be determined, use "" for that field.

Respond with ONLY a JSON object with these exact keys: jobTitle, companyName, jobDescription, jobUrl, hrEmail.
No other text.`;

function buildTextPrompt(rawText) {
  return `You are extracting structured job posting details from raw text a job seeker pasted (e.g. copied from LinkedIn or a job board).

${RULES}

JOB POST TEXT:
"""
${rawText.slice(0, 8000)}
"""`;
}

function buildMediaPrompt() {
  return `You are extracting structured job posting details from an attached image or PDF of a job posting (e.g. a screenshot of a LinkedIn post or job listing).

${RULES}`;
}

function normalizeExtraction(parsed) {
  return {
    jobTitle: (parsed.jobTitle || '').toString().trim(),
    companyName: (parsed.companyName || '').toString().trim(),
    jobDescription: (parsed.jobDescription || '').toString().trim(),
    jobUrl: (parsed.jobUrl || '').toString().trim(),
    hrEmail: (parsed.hrEmail || '').toString().trim(),
  };
}

async function extractFromText(rawText) {
  const parsed = await aiService.callModelForJson(buildTextPrompt(rawText), { maxTokens: 2048 });
  return normalizeExtraction(parsed);
}

async function extractFromMedia({ mimeType, base64Data }) {
  const parsed = await aiService.callModelForJson(buildMediaPrompt(), { media: { mimeType, base64Data }, maxTokens: 2048 });
  return normalizeExtraction(parsed);
}

module.exports = { extractFromText, extractFromMedia };
