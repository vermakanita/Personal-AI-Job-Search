const mongoose = require('mongoose');
const { REMINDER_RELATED_TYPE, REMINDER_PRIORITY, REMINDER_STATUS, NOTIFICATION_TYPE } = require('../utils/constants');

const reminderSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    profileId: { type: mongoose.Schema.Types.ObjectId, ref: 'Profile', required: true },
    relatedType: { type: String, enum: REMINDER_RELATED_TYPE, default: 'custom' },
    relatedId: { type: mongoose.Schema.Types.ObjectId, default: null },
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: '' },
    reminderAt: { type: Date, required: true },
    timezone: { type: String, default: 'Asia/Kolkata' },
    priority: { type: String, enum: REMINDER_PRIORITY, default: 'medium' },
    status: { type: String, enum: REMINDER_STATUS, default: 'pending' },
    notificationType: { type: String, enum: NOTIFICATION_TYPE, default: 'in_app' },
    // Prevents creating two reminders for the same underlying event (PRD 5.11).
    deduplicationKey: { type: String, default: '', index: true },
  },
  { timestamps: true }
);

reminderSchema.index({ userId: 1, status: 1, reminderAt: 1 });
reminderSchema.index({ userId: 1, deduplicationKey: 1 });

module.exports = mongoose.model('Reminder', reminderSchema);
