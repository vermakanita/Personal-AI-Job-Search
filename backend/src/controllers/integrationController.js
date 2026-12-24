const crypto = require('crypto');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { sendSuccess } = require('../utils/ApiResponse');
const IntegrationAccount = require('../models/IntegrationAccount');
const env = require('../config/env');
const googleOAuthService = require('../services/googleOAuthService');
const gmailService = require('../services/gmailService');
const integrationTokenService = require('../services/integrationTokenService');
const gmailSyncService = require('../services/gmailSyncService');
const { decrypt } = require('../utils/encryption');

// In-memory CSRF-nonce store for the OAuth `state` param: short-lived and
// single-user, so a Map is enough (a server restart mid-flow just means the
// user clicks Connect again - no data is lost). Keyed by nonce -> { userId, expiresAt }.
const oauthStateStore = new Map();
const STATE_TTL_MS = 10 * 60 * 1000;

function createState(userId) {
  const nonce = crypto.randomBytes(24).toString('hex');
  oauthStateStore.set(nonce, { userId, expiresAt: Date.now() + STATE_TTL_MS });
  return nonce;
}

function consumeState(nonce, userId) {
  const entry = oauthStateStore.get(nonce);
  oauthStateStore.delete(nonce);
  if (!entry || entry.expiresAt < Date.now() || entry.userId !== userId) return false;
  return true;
}

const list = asyncHandler(async (req, res) => {
  const accounts = await IntegrationAccount.find({ userId: req.user.id }).select('-encryptedTokenReference').lean();
  const gmail = accounts.find((a) => a.provider === 'gmail') || { provider: 'gmail', connectionStatus: 'not_connected' };
  sendSuccess(res, 200, { gmail, googleOAuthConfigured: googleOAuthService.isConfigured() });
});

const connect = asyncHandler(async (req, res) => {
  googleOAuthService.assertConfigured();
  const state = createState(req.user.id);
  const authUrl = googleOAuthService.getAuthUrl(state);
  res.redirect(authUrl);
});

const callback = asyncHandler(async (req, res) => {
  const { code, state, error } = req.query;
  const redirectBase = `${env.CLIENT_URL}/settings`;

  if (error) {
    return res.redirect(`${redirectBase}?gmail=denied`);
  }
  if (!code || !state || !consumeState(state, req.user.id)) {
    return res.redirect(`${redirectBase}?gmail=error&reason=invalid_state`);
  }

  try {
    const tokens = await googleOAuthService.exchangeCodeForTokens(code);
    const oauth2Client = googleOAuthService.buildClient({
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      expiryDate: tokens.expiry_date,
    });
    const accountEmail = await gmailService.getProfileEmail(oauth2Client);

    await integrationTokenService.saveTokens(req.user.id, {
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      expiryDate: tokens.expiry_date,
      accountEmail,
      scopes: googleOAuthService.GMAIL_SCOPES,
    });

    return res.redirect(`${redirectBase}?gmail=connected`);
  } catch (err) {
    console.error('[gmail-oauth] callback failed', err);
    return res.redirect(`${redirectBase}?gmail=error&reason=${encodeURIComponent(err.message || 'unknown')}`);
  }
});

const disconnect = asyncHandler(async (req, res) => {
  const account = await IntegrationAccount.findOne({ userId: req.user.id, provider: 'gmail' });
  if (account?.encryptedTokenReference) {
    try {
      const { refreshToken } = JSON.parse(decrypt(account.encryptedTokenReference));
      await googleOAuthService.revokeToken(refreshToken);
    } catch {
      // Best-effort - disconnecting locally must still succeed even if the
      // remote revoke call fails (token already expired, network error, etc).
    }
  }

  await IntegrationAccount.findOneAndUpdate(
    { userId: req.user.id, provider: 'gmail' },
    { connectionStatus: 'not_connected', encryptedTokenReference: '', scopes: [], tokenExpiry: null, accountEmail: '', lastError: '' },
    { upsert: true }
  );
  sendSuccess(res, 200, { disconnected: true });
});

const sync = asyncHandler(async (req, res) => {
  const summary = await gmailSyncService.runSyncForUser(req.user.id);
  sendSuccess(res, 200, summary);
});

module.exports = { list, connect, callback, disconnect, sync };
