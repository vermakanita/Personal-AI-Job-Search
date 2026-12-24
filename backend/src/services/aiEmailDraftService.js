const aiService = require('./aiService');
const ApiError = require('../utils/ApiError');

const KIND_LABELS = {
  application: 'a first application email for this job',
  follow_up_1: 'the first follow-up email, since there has been no reply yet',
  follow_up_2: 'the second and final follow-up email, since there has still been no reply',
  interview_confirmation: 'a reply confirming an interview invitation',
  reply: 'a reply to the recruiter\'s last message',
  other: 'a professional email related to this application',
};

/**
 * Collects only verified facts and flags what's missing, so the prompt
 * (and the model) never has to invent anything (PRD Phase 2 §4 rules).
 */
function buildFacts({ profile, job, company, recruiter }) {
  const missingInfo = [];

  if (!recruiter?.name) missingInfo.push('Recruiter name is unknown - the email will use a generic greeting.');
  if (!recruiter?.email) missingInfo.push('Recruiter email is unknown - you will need to fill in the recipient yourself.');
  if (!job?.description) missingInfo.push('Job description is empty - the email will stay generic about the role.');
  if (!profile?.skills?.length) missingInfo.push('No skills are saved on your profile - add them in Settings for a stronger draft.');

  const facts = {
    candidateName: profile?.name || 'Unknown',
    candidateCurrentRole: profile?.currentDesignation || '',
    candidateCurrentCompany: profile?.currentCompany || '',
    candidateExperience: profile?.totalExperience || '',
    candidateSkills: profile?.skills || [],
    jobTitle: job?.title || 'Unknown role',
    companyName: company?.name || 'Unknown company',
    jobDescriptionExcerpt: (job?.description || '').slice(0, 1200),
    recruiterName: recruiter?.name || '',
    recruiterDesignation: recruiter?.designation || '',
  };

  return { facts, missingInfo };
}

function buildPrompt({ facts, kind }) {
  const purpose = KIND_LABELS[kind] || KIND_LABELS.other;
  return `You are drafting ${purpose} on behalf of a real job candidate. Use ONLY the facts given below - never invent
a skill, employer, achievement, recruiter name, email address, or any other detail not listed here. If a detail you
would normally include (like the recruiter's name) is missing, write around it professionally (e.g. "Hello," instead
of inventing a name) rather than guessing.

Candidate facts:
- Name: ${facts.candidateName}
- Current role: ${facts.candidateCurrentRole || 'not provided'}
- Current company: ${facts.candidateCurrentCompany || 'not provided'}
- Total experience: ${facts.candidateExperience || 'not provided'}
- Skills: ${facts.candidateSkills.join(', ') || 'not provided'}

Job facts:
- Title: ${facts.jobTitle}
- Company: ${facts.companyName}
- Description excerpt: ${facts.jobDescriptionExcerpt || 'not provided'}

Recruiter facts:
- Name: ${facts.recruiterName || 'not provided'}
- Designation: ${facts.recruiterDesignation || 'not provided'}

Write in professional, concise English. Respond with ONLY a JSON object of the exact shape
{"subject": "...", "body": "..."} and nothing else - no markdown fences, no commentary.`;
}

/** Drafts an email for review - never saved or sent automatically. */
async function draftEmail({ profile, job, company, recruiter, kind }) {
  aiService.assertConfigured('AI email drafting requires AI_PROVIDER (anthropic or gemini) and AI_API_KEY to be configured (see README).');
  const { facts, missingInfo } = buildFacts({ profile, job, company, recruiter });
  const prompt = buildPrompt({ facts, kind });
  const raw = await aiService.callModel(prompt);
  const parsed = aiService.parseJsonResponse(raw);
  if (!parsed.subject || !parsed.body) throw new ApiError(502, 'AI response was missing a subject or body.');
  return { subject: parsed.subject, body: parsed.body, missingInfo, aiGenerated: true };
}

/**
 * Best-effort classification of what a recruiter reply means. Never
 * guesses: if AI isn't configured, or the model itself is unsure, this
 * returns 'pending_review' / 'unclassified' rather than assuming an outcome
 * (PRD Phase 2 §7).
 */
async function classifyReply(bodyText) {
  if (!aiService.isConfigured() || !bodyText?.trim()) return 'unclassified';

  const prompt = `Classify this recruiter email reply into exactly one of: informational, interview_invitation,
rejection, assessment, pending_review, other. Use "pending_review" if you are not reasonably confident. Respond with
ONLY the single lowercase label, nothing else.

Email body:
"""
${bodyText.slice(0, 3000)}
"""`;

  try {
    const raw = (await aiService.callModel(prompt)).trim().toLowerCase();
    const allowed = ['informational', 'interview_invitation', 'rejection', 'assessment', 'pending_review', 'other'];
    return allowed.includes(raw) ? raw : 'pending_review';
  } catch {
    return 'pending_review';
  }
}

module.exports = {
  isConfigured: aiService.isConfigured,
  assertConfigured: () => aiService.assertConfigured('AI email drafting requires AI_PROVIDER (anthropic or gemini) and AI_API_KEY to be configured (see README).'),
  draftEmail,
  classifyReply,
  buildFacts,
  buildPrompt,
};
