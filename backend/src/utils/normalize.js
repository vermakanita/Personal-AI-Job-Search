// Shared normalization helpers used for duplicate detection and search matching.
// Keeping these pure and dependency-free makes them easy to unit test.

/**
 * Normalizes a job URL so the same posting reached via different query
 * params/fragments/tracking params is recognized as the same job.
 */
function normalizeJobUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  try {
    const url = new URL(rawUrl.trim());
    url.hash = '';
    // Strip common tracking params that do not change the underlying posting.
    const trackingParams = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'ref', 'refId', 'trk'];
    trackingParams.forEach((p) => url.searchParams.delete(p));
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    let pathname = url.pathname.toLowerCase().replace(/\/+$/, '');
    const search = url.searchParams.toString();
    return `${host}${pathname}${search ? `?${search}` : ''}`;
  } catch {
    // Not a valid absolute URL - fall back to a simple lowercase/trim normalization.
    return rawUrl.trim().toLowerCase().replace(/\/+$/, '');
  }
}

function normalizeText(value) {
  if (!value || typeof value !== 'string') return '';
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function normalizeEmail(email) {
  if (!email || typeof email !== 'string') return '';
  return email.trim().toLowerCase();
}

module.exports = { normalizeJobUrl, normalizeText, normalizeEmail };
