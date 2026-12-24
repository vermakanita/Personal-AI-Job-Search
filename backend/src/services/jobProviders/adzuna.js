const env = require('../../config/env');
const ApiError = require('../../utils/ApiError');

function isConfigured() {
  return Boolean(env.ADZUNA_APP_ID && env.ADZUNA_APP_KEY);
}

function assertConfigured() {
  if (!isConfigured()) {
    throw new ApiError(501, 'Automated job search requires ADZUNA_APP_ID and ADZUNA_APP_KEY to be configured (see README).');
  }
}

// Every country Adzuna's public API supports. Confirmed directly from a live
// "UNSUPPORTED_COUNTRY" error response (not just third-party docs), which
// named exactly these 19 ISO 3166 codes - notably no gr or ru, and it does
// include be and ch. There is no single "worldwide" endpoint - a real search
// means looping over this list, one call per country.
const SUPPORTED_COUNTRIES = ['at', 'au', 'be', 'br', 'ca', 'ch', 'de', 'es', 'fr', 'gb', 'in', 'it', 'mx', 'nl', 'nz', 'pl', 'sg', 'us', 'za'];

/**
 * Resolves "all", or a comma-separated list, into actual country codes.
 * Reads ADZUNA_COUNTRIES by default; accepts an explicit override so
 * callers (and tests) don't have to mutate env to exercise this.
 */
function resolveCountries(rawOverride) {
  const raw = (rawOverride ?? env.ADZUNA_COUNTRIES ?? 'all').trim().toLowerCase();
  if (raw === 'all') return SUPPORTED_COUNTRIES;
  return raw
    .split(',')
    .map((c) => c.trim())
    .filter((c) => SUPPORTED_COUNTRIES.includes(c));
}

/**
 * Searches Adzuna's public job search API for one country - an official,
 * free-tier, ToS-compliant job board API. No scraping involved. Returns a
 * normalized list of postings; never invents fields Adzuna didn't actually
 * return.
 */
async function searchJobsInCountry({ country, keywords, location = '', page = 1, resultsPerPage = 20 }) {
  assertConfigured();

  const url = new URL(`https://api.adzuna.com/v1/api/jobs/${country}/search/${page}`);
  url.searchParams.set('app_id', env.ADZUNA_APP_ID);
  url.searchParams.set('app_key', env.ADZUNA_APP_KEY);
  url.searchParams.set('results_per_page', String(resultsPerPage));
  url.searchParams.set('what', keywords);
  if (location) url.searchParams.set('where', location);
  url.searchParams.set('content-type', 'application/json');

  const res = await fetch(url.toString());
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new ApiError(502, `Adzuna request failed for ${country} (${res.status}): ${text.slice(0, 300)}`);
  }
  const data = await res.json();

  return (data.results || []).map((r) => ({
    sourceJobId: String(r.id),
    title: r.title || 'Untitled role',
    companyName: r.company?.display_name || 'Unknown company',
    description: r.description || '',
    location: r.location?.display_name || '',
    country,
    salaryMin: r.salary_min || null,
    salaryMax: r.salary_max || null,
    jobUrl: r.redirect_url || '',
    createdAt: r.created ? new Date(r.created) : null,
  }));
}

/**
 * Searches every configured country (default: all 19 supported) for one
 * keyword. One call per country - keep to a single keyword per run to stay
 * within the free quota (~1,000 calls/month; 19 countries x 1 run/day x 30
 * days ≈ 570 calls/month).
 */
async function searchJobsWorldwide({ keywords, location = '', resultsPerPage = 20, countries: countriesOverride }) {
  // Checked once, outside the per-country loop: a missing API key is a
  // configuration problem, not a single country's hiccup, and must fail
  // loudly (501) rather than be swallowed into an empty-but-200 result.
  assertConfigured();

  const countries = countriesOverride ?? resolveCountries();
  const results = [];
  for (const country of countries) {
    try {
      const countryResults = await searchJobsInCountry({ country, keywords, location, resultsPerPage });
      results.push(...countryResults);
    } catch (err) {
      console.error(`[adzuna] search failed for ${country}:`, err.message);
      // One country's own API hiccup (its own request failing) should never
      // abort the whole worldwide run.
    }
  }
  return results;
}

module.exports = { isConfigured, assertConfigured, searchJobsInCountry, searchJobsWorldwide, SUPPORTED_COUNTRIES, resolveCountries };
