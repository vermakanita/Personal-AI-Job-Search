const aiService = require('./aiService');
const ApiError = require('../utils/ApiError');

/** Same "only verified facts" approach as aiEmailDraftService - never invents a skill, employer, project, or link. */
function buildFacts({ profile, jobTitle, companyName, jobDescription, recruiterName, resumeText }) {
  const missingInfo = [];

  if (!recruiterName) missingInfo.push('Recruiter name is unknown - the messages will use a generic greeting.');
  if (!jobDescription) missingInfo.push('Job description is empty - the messages will stay generic about the role.');
  if (!profile?.skills?.length) missingInfo.push('No skills are saved on your profile - add them in Settings for a stronger draft.');
  if (!resumeText) missingInfo.push('No resume text was available - the messages cannot reference your real projects, only your profile skills.');
  if (!profile?.linkedinUrl && !profile?.githubUrl && !profile?.portfolioUrl) {
    missingInfo.push('No LinkedIn/GitHub/portfolio link is saved on your profile - add them in Settings to include them.');
  }

  return {
    facts: {
      candidateName: profile?.name || 'Unknown',
      candidateCurrentRole: profile?.currentDesignation || '',
      candidateCurrentCompany: profile?.currentCompany || '',
      candidateExperience: profile?.totalExperience || '',
      candidateSkills: profile?.skills || [],
      linkedinUrl: profile?.linkedinUrl || '',
      githubUrl: profile?.githubUrl || '',
      portfolioUrl: profile?.portfolioUrl || '',
      resumeExcerpt: (resumeText || '').slice(0, 4000),
      jobTitle: jobTitle || 'Unknown role',
      companyName: companyName || 'Unknown company',
      jobDescriptionExcerpt: (jobDescription || '').slice(0, 1200),
      recruiterName: recruiterName || '',
    },
    missingInfo,
  };
}

function buildPrompt(facts) {
  const linkLines = [
    facts.linkedinUrl && `- LinkedIn: ${facts.linkedinUrl}`,
    facts.githubUrl && `- GitHub: ${facts.githubUrl}`,
    facts.portfolioUrl && `- Portfolio: ${facts.portfolioUrl}`,
  ]
    .filter(Boolean)
    .join('\n');

  return `You are drafting two short outreach messages on behalf of a real job candidate, to be copied and sent
manually (by the candidate themselves) on LinkedIn and WhatsApp - you are not sending anything yourself. Use ONLY
the facts given below - never invent a skill, employer, project, achievement, metric, link, or recruiter name not
listed here. If a detail you would normally use (like the recruiter's name, or a link) is missing, write around it
(e.g. "Hi," instead of inventing a name, or simply omit a link line) rather than guessing or inventing one.

Your goal: make the single strongest, most specific, HONEST case for why this candidate fits THIS job - not a
generic "I'm interested" message. Read the job description excerpt below, work out which 2-4 of the candidate's
real skills (from the Skills list and the resume excerpt) most directly match what it's actually asking for, and
name those specific technologies in the message. If the resume excerpt describes one real project that's genuinely
relevant to this role, reference it by name in one short clause (what it was / what it used) - only if it's
actually there; otherwise skip this instead of inventing one. A concrete, specific message that fulfills what the
recruiter is actually looking for gets replies - a vague one doesn't.

Candidate facts:
- Name: ${facts.candidateName}
- Current role: ${facts.candidateCurrentRole || 'not provided'}
- Current company: ${facts.candidateCurrentCompany || 'not provided'}
- Total experience: ${facts.candidateExperience || 'not provided'}
- Skills: ${facts.candidateSkills.join(', ') || 'not provided'}
${linkLines ? `\nLinks (include naturally, e.g. as a short signature line - only the ones actually listed here):\n${linkLines}` : '\nLinks: none provided - do not include a links line.'}

Resume excerpt (for real project/experience details - use only what's actually written here):
"""
${facts.resumeExcerpt || 'not provided'}
"""

Job facts:
- Title: ${facts.jobTitle}
- Company: ${facts.companyName}
- Description excerpt: ${facts.jobDescriptionExcerpt || 'not provided'}

Recruiter facts:
- Name: ${facts.recruiterName || 'not provided'}

Write two DIFFERENT messages:
1. linkedinMessage: a LinkedIn DM. Warm but professional, under 700 characters. Names the specific matching
   skills/technologies and the one relevant real project (if available), includes the links line if any links were
   given, and ends with a clear call to connect or reply.
2. whatsappMessage: a shorter, friendly but professional WhatsApp text, under 400 characters. Names 1-2 of the most
   relevant real skills, mentions a tailored resume is available, and asks if the opportunity is still open.

Respond with ONLY a JSON object of the exact shape {"linkedinMessage": "...", "whatsappMessage": "..."} and nothing
else - no markdown fences, no commentary.`;
}

/** Drafts both messages for the candidate to copy and send themselves - nothing here is ever sent automatically. */
async function draftSocialMessages({ profile, jobTitle, companyName, jobDescription, recruiterName, resumeText }) {
  aiService.assertConfigured('Generating LinkedIn/WhatsApp drafts requires AI_PROVIDER (anthropic or gemini) and AI_API_KEY to be configured (see README).');
  const { facts, missingInfo } = buildFacts({ profile, jobTitle, companyName, jobDescription, recruiterName, resumeText });
  const parsed = await aiService.callModelForJson(buildPrompt(facts), { maxTokens: 1024 });
  if (!parsed.linkedinMessage || !parsed.whatsappMessage) throw new ApiError(502, 'AI response was missing a linkedinMessage or whatsappMessage.');
  return { linkedinMessage: parsed.linkedinMessage, whatsappMessage: parsed.whatsappMessage, missingInfo };
}

module.exports = { draftSocialMessages, buildFacts, buildPrompt };
