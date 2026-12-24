const aiService = require('./aiService');
const ApiError = require('../utils/ApiError');

function buildPrompt({ resumeText, profile, jobTitle, companyName, jobDescription }) {
  return `You are tailoring a real job candidate's resume for one specific application. Use ONLY facts already
present in the RESUME TEXT below - never invent a skill, employer, job title, achievement, date, or any other detail
that is not already there. You may reorder, re-emphasize, or more concisely rephrase existing content to better match
the job's priorities. Do not add any bullet point describing experience that is not already in the resume text.

RESUME TEXT (the candidate's real, existing resume, extracted from their uploaded file):
"""
${resumeText.slice(0, 6000)}
"""

Candidate facts on file (context only - never contradict the resume text above):
- Name: ${profile?.name || 'Unknown'}
- Skills on file: ${(profile?.skills || []).join(', ') || 'not provided'}

Job being applied to:
- Title: ${jobTitle}
- Company: ${companyName}
- Description: ${(jobDescription || '').slice(0, 3000) || 'not provided'}

Respond with ONLY a JSON object of this exact shape, nothing else - no markdown fences, no commentary:
{"name": "...", "contact": "...", "summary": "2-3 sentence professional summary tailored to this job, using only real facts from the resume text", "skills": ["..."], "experience": [{"title": "...", "company": "...", "duration": "...", "bullets": ["..."]}], "education": [{"degree": "...", "institution": "...", "year": "..."}]}
"contact" is the candidate's email/phone/location if present in the resume text. Every value must come from the
resume text - if a section isn't present there, return an empty array or empty string for it rather than inventing
one.`;
}

/**
 * Produces a tailored resume structure from the candidate's real, existing
 * resume text - never a resume invented from scratch. If AI isn't
 * configured, or the resume has no extracted text, this throws rather than
 * fabricating content (PRD non-negotiable: never invent experience).
 */
async function tailorResume({ resumeText, profile, jobTitle, companyName, jobDescription }) {
  aiService.assertConfigured('AI resume tailoring requires AI_PROVIDER (anthropic or gemini) and AI_API_KEY to be configured (see README).');
  if (!resumeText || !resumeText.trim()) {
    throw ApiError.badRequest('This resume has no extracted text to tailor - try re-uploading it as a PDF or DOCX.');
  }

  const prompt = buildPrompt({ resumeText, profile, jobTitle, companyName, jobDescription });
  const raw = await aiService.callModel(prompt, { maxTokens: 1536 });
  const parsed = aiService.parseJsonResponse(raw);

  return {
    name: parsed.name || profile?.name || '',
    contact: parsed.contact || '',
    summary: parsed.summary || '',
    skills: Array.isArray(parsed.skills) ? parsed.skills : [],
    experience: Array.isArray(parsed.experience) ? parsed.experience : [],
    education: Array.isArray(parsed.education) ? parsed.education : [],
  };
}

module.exports = { tailorResume, buildPrompt };
