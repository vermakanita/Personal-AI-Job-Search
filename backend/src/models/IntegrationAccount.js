const mongoose = require('mongoose');
const { INTEGRATION_PROVIDER, INTEGRATION_STATUS } = require('../utils/constants');

// Phase 1 defines the shape; Phase 2 (Gmail OAuth) populates it.
// Tokens are never stored in plaintext - encryptedTokenReference points at a
// secret-store entry/encrypted blob, not the raw refresh token itself.
const integrationAccountSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    provider: { type: String, enum: INTEGRATION_PROVIDER, required: true },
    accountEmail: { type: String, trim: true, default: '' },
    encryptedTokenReference: { type: String, default: '' },
    scopes: { type: [String], default: [] },
    connectionStatus: { type: String, enum: INTEGRATION_STATUS, default: 'not_connected' },
    tokenExpiry: { type: Date, default: null },
    lastSyncAt: { type: Date, default: null },
    lastError: { type: String, default: '' },
  },
  { timestamps: true }
);

integrationAccountSchema.index({ userId: 1, provider: 1 }, { unique: true });

module.exports = mongoose.model('IntegrationAccount', integrationAccountSchema);
