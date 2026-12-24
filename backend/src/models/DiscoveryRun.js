const mongoose = require('mongoose');
const { JOB_DISCOVERY_PROVIDER, DISCOVERY_RUN_STATUS } = require('../utils/constants');

// One document per automated search-and-apply cycle, so "how many jobs did
// the AI find and what did it do with them" is a real, queryable history
// rather than something inferred after the fact.
const discoveryRunSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    provider: { type: String, enum: JOB_DISCOVERY_PROVIDER, required: true },
    status: { type: String, enum: DISCOVERY_RUN_STATUS, default: 'running' },
    triggeredBy: { type: String, enum: ['schedule', 'manual'], default: 'manual' },
    startedAt: { type: Date, default: Date.now },
    completedAt: { type: Date, default: null },
    counts: {
      fetched: { type: Number, default: 0 },
      newJobs: { type: Number, default: 0 },
      duplicates: { type: Number, default: 0 },
      matched: { type: Number, default: 0 }, // passed the match-score threshold
      applied: { type: Number, default: 0 },
      blockedNoEmail: { type: Number, default: 0 },
      skippedLowMatch: { type: Number, default: 0 },
      skippedCapReached: { type: Number, default: 0 },
      failed: { type: Number, default: 0 },
    },
    error: { type: String, default: '' },
  },
  { timestamps: true }
);

discoveryRunSchema.index({ userId: 1, startedAt: -1 });

module.exports = mongoose.model('DiscoveryRun', discoveryRunSchema);
