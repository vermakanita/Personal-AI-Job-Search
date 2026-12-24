const { google } = require('googleapis');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');

// Minimum scopes for what this app actually does: send mail on your behalf,
// and read mail to detect recruiter replies / sync sent copies. No broader
// gmail.modify or full-account scope is requested (PRD Phase 2 §2).
const GMAIL_SCOPES = ['https://www.googleapis.com/auth/gmail.send', 'https://www.googleapis.com/auth/gmail.readonly'];

function isConfigured() {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.GOOGLE_REDIRECT_URI);
}

function assertConfigured() {
  if (!isConfigured()) {
    throw new ApiError(
      501,
      'Gmail OAuth is not configured yet. Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and GOOGLE_REDIRECT_URI (see README).'
    );
  }
}

function createOAuthClient() {
  assertConfigured();
  return new google.auth.OAuth2(env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET, env.GOOGLE_REDIRECT_URI);
}

function getAuthUrl(state) {
  const client = createOAuthClient();
  return client.generateAuthUrl({
    access_type: 'offline', // required to receive a refresh_token
    prompt: 'consent', // forces Google to re-issue a refresh_token even on reconnect
    scope: GMAIL_SCOPES,
    state,
  });
}

async function exchangeCodeForTokens(code) {
  const client = createOAuthClient();
  const { tokens } = await client.getToken(code);
  return tokens; // { access_token, refresh_token, scope, token_type, expiry_date }
}

/**
 * Builds an authenticated OAuth2 client from stored credentials. Registers a
 * 'tokens' listener so that whenever google-auth-library silently refreshes
 * the access token during an API call, onTokensRefreshed is called with the
 * new values to persist (PRD Phase 2 §2: "Automatically refresh expired
 * access tokens where possible").
 */
function buildClient({ accessToken, refreshToken, expiryDate }, onTokensRefreshed) {
  const client = createOAuthClient();
  client.setCredentials({ access_token: accessToken, refresh_token: refreshToken, expiry_date: expiryDate });
  if (onTokensRefreshed) {
    client.on('tokens', (tokens) => {
      onTokensRefreshed({
        accessToken: tokens.access_token || accessToken,
        refreshToken: tokens.refresh_token || refreshToken, // Google only sends a new one occasionally
        expiryDate: tokens.expiry_date || null,
      });
    });
  }
  return client;
}

async function revokeToken(accessOrRefreshToken) {
  const client = createOAuthClient();
  try {
    await client.revokeToken(accessOrRefreshToken);
  } catch {
    // Best-effort: if Google already expired/invalidated it, there is
    // nothing left to revoke - disconnecting locally still must succeed.
  }
}

module.exports = { GMAIL_SCOPES, isConfigured, assertConfigured, getAuthUrl, exchangeCodeForTokens, buildClient, revokeToken };
