const mongoose = require('mongoose');
const { EMAIL_DIRECTION, EMAIL_TYPE, EMAIL_STATUS, EMAIL_MATCH_STATUS, REPLY_CLASSIFICATION } = require('../utils/constants');

const emailLogSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // Optional as of Phase 2: a synced Gmail message that cannot be
    // confidently matched to an application lands here with applicationId
    // null and matchStatus 'unmatched', for manual linking (PRD Phase 2 §6).
    applicationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Application', default: null },
    recruiterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Recruiter', default: null },
    direction: { type: String, enum: EMAIL_DIRECTION, required: true },
    from: { type: String, trim: true, default: '' },
    to: { type: String, trim: true, default: '' },
    cc: { type: [String], default: [] },
    subject: { type: String, trim: true, default: '' },
    body: { type: String, default: '' },
    emailType: { type: String, enum: EMAIL_TYPE, default: 'other' },
    status: { type: String, enum: EMAIL_STATUS, default: 'draft' },
    gmailMessageId: { type: String, default: '', index: true },
    gmailThreadId: { type: String, default: '', index: true },
    sentAt: { type: Date, default: null },
    receivedAt: { type: Date, default: null },
    failureReason: { type: String, default: '' },
    syncedAt: { type: Date, default: null },
    matchStatus: { type: String, enum: EMAIL_MATCH_STATUS, default: 'matched' },
    replyClassification: { type: String, enum: REPLY_CLASSIFICATION, default: 'unclassified' },
    source: { type: String, enum: ['manual', 'gmail_send', 'gmail_sync'], default: 'manual' },
  },
  { timestamps: true }
);

emailLogSchema.index({ userId: 1, applicationId: 1, sentAt: -1 });
emailLogSchema.index({ userId: 1, applicationId: 1, receivedAt: -1 });
emailLogSchema.index({ userId: 1, matchStatus: 1 });
// A given Gmail message must only ever be recorded once per user, so
// repeated syncs can never create duplicates (PRD Phase 2 §6/§9).
emailLogSchema.index(
  { userId: 1, gmailMessageId: 1 },
  { unique: true, partialFilterExpression: { gmailMessageId: { $gt: '' } } }
);

module.exports = mongoose.model('EmailLog', emailLogSchema);
