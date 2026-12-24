const env = require('../config/env');
const ApiError = require('../utils/ApiError');

const SUPPORTED_PROVIDERS = ['anthropic', 'gemini'];

function isConfigured() {
  return SUPPORTED_PROVIDERS.includes(env.AI_PROVIDER) && Boolean(env.AI_API_KEY);
}

function assertConfigured(featureMessage) {
  if (!isConfigured()) {
    throw new ApiError(501, featureMessage || 'This AI feature requires AI_PROVIDER (anthropic or gemini) and AI_API_KEY to be configured (see README).');
  }
}

/** Anthropic's Messages API - paid, no free tier. */
async function callAnthropic(prompt, { maxTokens = 1024 } = {}) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': env.AI_API_KEY,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: env.AI_MODEL,
      max_tokens: maxTokens,
      messages: [{ role: 'user', content: prompt }],
    }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new ApiError(502, `AI provider request failed (${res.status}): ${text.slice(0, 300)}`);
  }

  const data = await res.json();
  const text = data?.content?.[0]?.text;
  if (!text) throw new ApiError(502, 'AI provider returned an empty response.');
  return text;
}

/**
 * Google's Gemini API - has a genuinely free tier (no card needed, rate
 * limited rather than spend limited). Same prompt-based "respond with only
 * JSON" convention as Anthropic, so parseJsonResponse below works unchanged
 * for either provider.
 */
async function callGemini(prompt, { maxTokens = 1024 } = {}) {
  const model = env.AI_MODEL;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${env.AI_API_KEY}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { maxOutputTokens: maxTokens },
    }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new ApiError(502, `AI provider request failed (${res.status}): ${text.slice(0, 300)}`);
  }

  const data = await res.json();
  const blockReason = data?.promptFeedback?.blockReason;
  if (blockReason) throw new ApiError(502, `AI provider blocked the request (${blockReason}).`);

  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new ApiError(502, 'AI provider returned an empty response.');
  return text;
}

/** Dispatches to whichever provider is configured. Every caller should use this, not a provider-specific function directly. */
async function callModel(prompt, options = {}) {
  assertConfigured();
  if (env.AI_PROVIDER === 'gemini') return callGemini(prompt, options);
  return callAnthropic(prompt, options);
}

function parseJsonResponse(text) {
  const cleaned = text.trim().replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```\s*$/i, '');
  try {
    return JSON.parse(cleaned);
  } catch {
    throw new ApiError(502, 'AI response could not be parsed as the expected JSON shape.');
  }
}

module.exports = { isConfigured, assertConfigured, callModel, callAnthropic, callGemini, parseJsonResponse };
