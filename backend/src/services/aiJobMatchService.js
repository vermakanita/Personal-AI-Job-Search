const env = require('../config/env');
const aiService = require('./aiService');

// Gemini's free tier allows 15 requests/minute; 4.5s apart stays under it.
const GEMINI_MIN_GAP_MS = 4500;
let nextGeminiSlot = 0;

async function waitForGeminiSlot() {
  if (env.AI_PROVIDER !== 'gemini') return;
  const now = Date.now();
  const slot = Math.max(now, nextGeminiSlot);
  nextGeminiSlot = slot + GEMINI_MIN_GAP_MS;
  if (slot > now) await new Promise((resolve) => setTimeout(resolve, slot - now));
}

function buildPrompt({ profile, job }) {
  return `Evaluate how well this job fits this candidate. Use ONLY the facts given below - never invent a skill,
requirement, or qualification not listed here.

Candidate facts:
- Current role: ${profile?.currentDesignation || 'not provided'}
- Total experience: ${profile?.totalExperience || 'not provided'}
- Skills: ${(profile?.skills || []).join(', ') || 'not provided'}
- Target roles: ${(profile?.targetRoles || []).join(', ') || 'not provided'}

Job facts:
- Title: ${job.title}
- Company: ${job.companyName}
- Location: ${job.location || 'not provided'}
- Description: ${(job.description || '').slice(0, 3000) || 'not provided'}

Respond with ONLY a JSON object of the exact shape
{"matchScore": <0-100 integer>, "explanation": "<1-2 sentences, cite specific overlapping/missing skills>", "matchingSkills": ["..."], "missingSkills": ["..."]}
and nothing else - no markdown fences, no commentary. matchingSkills/missingSkills must only use skills explicitly
mentioned in the facts above - never invent a skill name.`;
}

async function requestMatch(prompt) {
  await waitForGeminiSlot();
  return aiService.parseJsonResponse(await aiService.callModel(prompt, { maxTokens: 512 }));
}

/**
 * Scores a job against the real candidate profile. If AI isn't configured,
 * returns a neutral "not scored" result rather than fabricating a number -
 * the job still gets saved, just without a confident match score.
 */
async function matchJob({ profile, job }) {
  if (!aiService.isConfigured()) {
    return { matchScore: null, explanation: 'AI matching is not configured - this job was saved unscored.', matchingSkills: [], missingSkills: [] };
  }

  try {
    const prompt = buildPrompt({ profile, job });
    // Free-tier Gemini often cuts its JSON short or returns 503; not callModelForJson, whose retry isn't paced.
    const parsed = await requestMatch(prompt).catch(() => requestMatch(prompt));
    const matchScore = Number.isFinite(parsed.matchScore) ? Math.max(0, Math.min(100, Math.round(parsed.matchScore))) : null;
    return {
      matchScore,
      explanation: parsed.explanation || '',
      matchingSkills: Array.isArray(parsed.matchingSkills) ? parsed.matchingSkills : [],
      missingSkills: Array.isArray(parsed.missingSkills) ? parsed.missingSkills : [],
    };
  } catch (err) {
    return { matchScore: null, explanation: `AI matching failed: ${err.message}`, matchingSkills: [], missingSkills: [] };
  }
}

module.exports = { matchJob };
