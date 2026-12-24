const mongoose = require('mongoose');
const { APPLICATION_STATUS, APPLICATION_METHOD, MAX_FOLLOW_UPS } = require('../utils/constants');

const statusHistorySchema = new mongoose.Schema(
  {
    status: { type: String, enum: APPLICATION_STATUS, required: true },
    note: { type: String, trim: true, default: '' },
    changedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const applicationSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    profileId: { type: mongoose.Schema.Types.ObjectId, ref: 'Profile', required: true },
    jobId: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', required: true },
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
    recruiterIds: { type: [mongoose.Schema.Types.ObjectId], ref: 'Recruiter', default: [] },
    resumeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Resume', default: null },
    status: { type: String, enum: APPLICATION_STATUS, default: 'Draft' },
    statusHistory: { type: [statusHistorySchema], default: [] },
    applicationMethod: { type: String, enum: APPLICATION_METHOD, default: 'manual' },
    applicationUrl: { type: String, trim: true, default: '' },
    appliedAt: { type: Date, default: null },

    // Follow-up policy (PRD 5.9): hard cap of 2, enforced in followUpService, never by the client.
    followUpCount: { type: Number, default: 0, min: 0, max: MAX_FOLLOW_UPS },
    maxFollowUps: { type: Number, default: MAX_FOLLOW_UPS, immutable: true },
    lastFollowUpAt: { type: Date, default: null },
    nextFollowUpAt: { type: Date, default: null },
    followUpsPaused: { type: Boolean, default: false },
    followUpHistory: {
      type: [
        {
          attemptNumber: Number,
          sentAt: Date,
          status: { type: String, enum: ['sent', 'failed'], default: 'sent' },
          failureReason: String,
          emailLogId: { type: mongoose.Schema.Types.ObjectId, ref: 'EmailLog' },
        },
      ],
      default: [],
    },

    // Explicit re-attempt support (PRD 5.6 duplicate prevention): a genuine second
    // attempt at the same job is modeled here instead of weakening duplicate checks.
    attemptNumber: { type: Number, default: 1 },
    supersedesApplicationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Application', default: null },

    closedReason: { type: String, trim: true, default: '' },
    notes: { type: String, trim: true, default: '' },
    evidence: { type: String, trim: true, default: '' },
    source: { type: String, trim: true, default: 'manual' },
    importedFrom: { type: String, trim: true, default: '' },
    archivedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

applicationSchema.index({ userId: 1, profileId: 1, jobId: 1 });
applicationSchema.index({ userId: 1, status: 1, nextFollowUpAt: 1 });
applicationSchema.index({ userId: 1, archivedAt: 1 });

module.exports = mongoose.model('Application', applicationSchema);
