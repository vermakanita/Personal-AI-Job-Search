const crypto = require('crypto');
const env = require('../config/env');
const ApiError = require('./ApiError');

const ALGORITHM = 'aes-256-gcm';

// Validated lazily (only when something actually tries to encrypt/decrypt a
// token) so Phase 1 usage, which never touches Gmail, never needs this set.
function getKey() {
  const raw = env.TOKEN_ENCRYPTION_KEY;
  if (!raw || raw.length !== 64) {
    throw ApiError.badRequest(
      'TOKEN_ENCRYPTION_KEY is not configured correctly. It must be a 64-character hex string (32 bytes) - see .env.example.'
    );
  }
  return Buffer.from(raw, 'hex');
}

/**
 * Encrypts a UTF-8 string (we use it for a JSON blob of OAuth tokens) with
 * AES-256-GCM. Output packs iv + authTag + ciphertext into one base64 string
 * so a single DB column can hold it - this is never the raw token itself.
 */
function encrypt(plainText) {
  const key = getKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const ciphertext = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return Buffer.concat([iv, authTag, ciphertext]).toString('base64');
}

function decrypt(packedBase64) {
  const key = getKey();
  const packed = Buffer.from(packedBase64, 'base64');
  const iv = packed.subarray(0, 12);
  const authTag = packed.subarray(12, 28);
  const ciphertext = packed.subarray(28);
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
}

module.exports = { encrypt, decrypt };
