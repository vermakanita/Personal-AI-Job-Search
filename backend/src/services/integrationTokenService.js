const IntegrationAccount = require('../models/IntegrationAccount');
const { encrypt, decrypt } = require('../utils/encryption');
const googleOAuthService = require('./googleOAuthService');
const ApiError = require('../utils/ApiError');

/** Encrypts {accessToken, refreshToken, expiryDate} as one opaque blob. */
function packTokens(tokens) {
  return encrypt(JSON.stringify(tokens));
}

function unpackTokens(encryptedTokenReference) {
  return JSON.parse(decrypt(encryptedTokenReference));
}

async function saveTokens(userId, { accessToken, refreshToken, expiryDate, accountEmail, scopes }) {
  const existing = await IntegrationAccount.findOne({ userId, provider: 'gmail' });
  // Google only returns a refresh_token on the very first consent (or when
  // prompt=consent forces re-issue); keep the previous one if a later
  // exchange/refresh does not include a new one.
  const finalRefreshToken = refreshToken || (existing ? unpackTokens(existing.encryptedTokenReference).refreshToken : null);
  if (!finalRefreshToken) {
    throw ApiError.badRequest('Google did not return a refresh token. Disconnect any prior grant at myaccount.google.com/permissions and try connecting again.');
  }

  const encryptedTokenReference = packTokens({ accessToken, refreshToken: finalRefreshToken, expiryDate });
  return IntegrationAccount.findOneAndUpdate(
    { userId, provider: 'gmail' },
    {
      accountEmail,
      encryptedTokenReference,
      scopes,
      connectionStatus: 'connected',
      tokenExpiry: expiryDate ? new Date(expiryDate) : null,
      lastError: '',
    },
    { upsert: true, new: true }
  );
}

/**
 * Loads the stored Gmail account and returns a ready-to-use OAuth2 client
 * that will persist any silently-refreshed access token back to the DB.
 */
async function getConnectedClient(userId) {
  const account = await IntegrationAccount.findOne({ userId, provider: 'gmail' });
  if (!account || account.connectionStatus !== 'connected' || !account.encryptedTokenReference) {
    throw ApiError.badRequest('Gmail is not connected. Connect it from Settings first.');
  }

  const tokens = unpackTokens(account.encryptedTokenReference);
  const oauth2Client = googleOAuthService.buildClient(tokens, async (refreshed) => {
    account.encryptedTokenReference = packTokens(refreshed);
    account.tokenExpiry = refreshed.expiryDate ? new Date(refreshed.expiryDate) : null;
    await account.save();
  });

  return { oauth2Client, account };
}

async function markError(userId, message) {
  await IntegrationAccount.findOneAndUpdate({ userId, provider: 'gmail' }, { lastError: message });
}

async function markSynced(userId) {
  await IntegrationAccount.findOneAndUpdate({ userId, provider: 'gmail' }, { lastSyncAt: new Date(), lastError: '' });
}

module.exports = { saveTokens, getConnectedClient, markError, markSynced };
