const mongoose = require('mongoose');
const { ACTIVITY_SOURCE } = require('../utils/constants');

const activityLogSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    profileId: { type: mongoose.Schema.Types.ObjectId, ref: 'Profile', default: null },
    entityType: { type: String, required: true }, // 'job' | 'application' | 'interview' | ...
    entityId: { type: mongoose.Schema.Types.ObjectId, required: true },
    action: { type: String, required: true }, // 'created' | 'updated' | 'status_changed' | ...
    oldValue: { type: mongoose.Schema.Types.Mixed, default: null },
    newValue: { type: mongoose.Schema.Types.Mixed, default: null },
    source: { type: String, enum: ACTIVITY_SOURCE, default: 'user' },
    performedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

activityLogSchema.index({ userId: 1, entityType: 1, entityId: 1, performedAt: -1 });
activityLogSchema.index({ userId: 1, performedAt: -1 });

module.exports = mongoose.model('ActivityLog', activityLogSchema);
