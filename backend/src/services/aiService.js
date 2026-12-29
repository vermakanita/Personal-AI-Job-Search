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

/** Same as callAnthropic, but with one image or PDF attached (Anthropic's vision/document understanding). */
async function callAnthropicWithMedia(prompt, { mimeType, base64Data }, { maxTokens = 1024 } = {}) {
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
      messages: [
        {
          role: 'user',
          content: [
            { type: mimeType === 'application/pdf' ? 'document' : 'image', source: { type: 'base64', media_type: mimeType, data: base64Data } },
            { type: 'text', text: prompt },
          ],
        },
      ],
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

/** Same as callGemini, but with one image or PDF attached (Gemini's native multimodal input). */
async function callGeminiWithMedia(prompt, { mimeType, base64Data }, { maxTokens = 1024 } = {}) {
  const model = env.AI_MODEL;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${env.AI_API_KEY}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: mimeType, data: base64Data } }] }],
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

/** Dispatches to whichever provider is configured, with one image/PDF attached alongside the prompt. */
async function callModelWithMedia(prompt, media, options = {}) {
  assertConfigured();
  if (env.AI_PROVIDER === 'gemini') return callGeminiWithMedia(prompt, media, options);
  return callAnthropicWithMedia(prompt, media, options);
}

function parseJsonResponse(text) {
  const cleaned = text.trim().replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```\s*$/i, '');
  try {
    return JSON.parse(cleaned);
  } catch {
    const snippet = cleaned.slice(0, 500) + (cleaned.length > 500 ? '...' : '');
    throw new ApiError(502, `AI response could not be parsed as the expected JSON shape. Raw response: ${snippet || '(empty)'}`);
  }
}

/**
 * Calls the model and parses its response as JSON, retrying once if the response comes back
 * incomplete. Free-tier Gemini occasionally returns a truncated body (finishReason: STOP, but the
 * JSON itself cuts off mid-string) - rare, but a plain retry reliably gets a complete response on
 * the next try, since it's a transient infra hiccup rather than a prompt problem.
 */
async function callModelForJson(prompt, { media, maxRetries = 1, ...callOptions } = {}) {
  let lastError;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const raw = media ? await callModelWithMedia(prompt, media, callOptions) : await callModel(prompt, callOptions);
    try {
      return parseJsonResponse(raw);
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError;
}

module.exports = {
  isConfigured,
  assertConfigured,
  callModel,
  callAnthropic,
  callGemini,
  callModelWithMedia,
  callAnthropicWithMedia,
  callGeminiWithMedia,
  callModelForJson,
  parseJsonResponse,
};
