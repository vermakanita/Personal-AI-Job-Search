const mongoose = require('mongoose');
const { INTERVIEW_TYPE, INTERVIEW_MODE, INTERVIEW_STATUS, INTERVIEW_OUTCOME } = require('../utils/constants');

const interviewSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    applicationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Application', required: true },
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
    round: { type: Number, default: 1 },
    roundName: { type: String, trim: true, default: '' },
    interviewType: { type: String, enum: INTERVIEW_TYPE, default: 'other' },
    interviewDate: { type: Date, required: true },
    timezone: { type: String, default: 'Asia/Kolkata' },
    mode: { type: String, enum: INTERVIEW_MODE, default: 'online' },
    meetingLink: { type: String, trim: true, default: '' },
    location: { type: String, trim: true, default: '' },
    interviewerName: { type: String, trim: true, default: '' },
    interviewerDesignation: { type: String, trim: true, default: '' },
    status: { type: String, enum: INTERVIEW_STATUS, default: 'scheduled' },
    outcome: { type: String, enum: INTERVIEW_OUTCOME, default: 'pending' },
    feedback: { type: String, trim: true, default: '' },
    nextRoundDate: { type: Date, default: null },
    notes: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

interviewSchema.index({ userId: 1, applicationId: 1, interviewDate: 1 });

module.exports = mongoose.model('Interview', interviewSchema);
