// Tests must never depend on the developer's real .env file - each test
// file sets exactly the env vars it needs (see tests/setup.js and the
// per-file overrides in the gmail* test files). Loading the real .env here
// unconditionally would leak real credentials into test runs and make test
// outcomes depend on whatever happens to be configured locally.
if (process.env.NODE_ENV !== 'test') {
  require('dotenv').config();
}

const required = ['MONGODB_URI', 'JWT_SECRET'];

function loadEnv() {
  const env = {
    NODE_ENV: process.env.NODE_ENV || 'development',
    PORT: Number(process.env.PORT) || 5000,
    // Reverse proxies in front of the app: 0 when run directly, 1 on a typical host.
    TRUST_PROXY_HOPS: Number(process.env.TRUST_PROXY_HOPS ?? (process.env.NODE_ENV === 'production' ? 1 : 0)) || 0,
    CLIENT_URL: process.env.CLIENT_URL || 'http://localhost:5173',
    MONGODB_URI: process.env.MONGODB_URI,
    JWT_SECRET: process.env.JWT_SECRET,
    JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
    COOKIE_NAME: process.env.COOKIE_NAME || 'jsp_token',
    FILE_STORAGE_PROVIDER: process.env.FILE_STORAGE_PROVIDER || 'local',
    UPLOAD_DIR: process.env.UPLOAD_DIR || 'uploads',
    MAX_UPLOAD_MB: Number(process.env.MAX_UPLOAD_MB) || 10,
    GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID || '',
    GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET || '',
    GOOGLE_REDIRECT_URI: process.env.GOOGLE_REDIRECT_URI || '',
    TOKEN_ENCRYPTION_KEY: process.env.TOKEN_ENCRYPTION_KEY || '',
    GMAIL_SYNC_INTERVAL_MINUTES: Number(process.env.GMAIL_SYNC_INTERVAL_MINUTES) || 15,
    AI_PROVIDER: process.env.AI_PROVIDER || '',
    AI_API_KEY: process.env.AI_API_KEY || '',
    // Default model depends on the provider: Gemini's free-tier model name
    // differs from Anthropic's cheapest paid one. Only used when AI_MODEL
    // itself isn't set explicitly.
    AI_MODEL: process.env.AI_MODEL || (process.env.AI_PROVIDER === 'gemini' ? 'gemini-3.5-flash-lite' : 'claude-haiku-5-5'),
    ADZUNA_APP_ID: process.env.ADZUNA_APP_ID || '',
    ADZUNA_APP_KEY: process.env.ADZUNA_APP_KEY || '',
    // "all" = every country Adzuna supports (worldwide search), or a
    // comma-separated subset e.g. "in,us,gb" to narrow it and search more often.
    ADZUNA_COUNTRIES: process.env.ADZUNA_COUNTRIES || 'all',
    // Default: once a day. Worldwide search already makes one API call per
    // country per run, so running more often than this risks the free quota.
    DISCOVERY_INTERVAL_MINUTES: Number(process.env.DISCOVERY_INTERVAL_MINUTES) || 1440,
  };

  if (env.NODE_ENV !== 'test') {
    const missing = required.filter((key) => !process.env[key]);
    if (missing.length > 0) {
      throw new Error(
        `Missing required environment variables: ${missing.join(', ')}. Copy backend/.env.example to backend/.env and fill them in.`
      );
    }
  }

  return env;
}

module.exports = loadEnv();
