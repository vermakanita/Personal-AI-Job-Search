const mongoose = require('mongoose');

const profileSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, trim: true, lowercase: true },
    phone: { type: String, trim: true },
    currentCompany: { type: String, trim: true },
    currentDesignation: { type: String, trim: true },
    location: { type: String, trim: true },
    totalExperience: { type: String, trim: true }, // free text, e.g. "2+ years"
    skills: { type: [String], default: [] },
    linkedinUrl: { type: String, trim: true, default: '' },
    githubUrl: { type: String, trim: true, default: '' },
    portfolioUrl: { type: String, trim: true, default: '' },
    targetRoles: { type: [String], default: [] },
    preferredLocations: { type: [String], default: [] },
    workModes: { type: [String], default: [] },
    preferredExperienceRange: {
      minYears: { type: Number, default: 0 },
      maxYears: { type: Number, default: 3 },
    },
    salaryPreference: { type: String, trim: true, default: '' },
    preferences: {
      followUpDefaultDays: { type: Number, default: 5 },
      dailySummaryTimes: { type: [String], default: ['09:00', '14:00', '18:00', '20:00'] },
      timezone: { type: String, default: 'Asia/Kolkata' },
    },

    // Phase 4/5: automated job discovery and auto-apply. Off by default -
    // you turn it on deliberately, not on first use of the app.
    automation: {
      enabled: { type: Boolean, default: false },
      dailySendCap: { type: Number, default: 10, min: 1, max: 100 },
      matchScoreThreshold: { type: Number, default: 70, min: 0, max: 100 },
      searchSchedule: { type: [String], default: ['09:00', '14:00', '18:00', '20:00'] },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Profile', profileSchema);
