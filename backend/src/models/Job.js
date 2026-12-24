const mongoose = require('mongoose');
const { JOB_STATUS, JOB_STATE, WORK_MODE, JOB_SOURCE, HR_EMAIL_SOURCE, AUTO_APPLY_STATUS } = require('../utils/constants');
const { normalizeJobUrl, normalizeText } = require('../utils/normalize');

const jobSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
    title: { type: String, required: true, trim: true },
    normalizedTitle: { type: String, required: true },
    description: { type: String, trim: true, default: '' },
    requiredExperienceMin: { type: Number, default: null },
    requiredExperienceMax: { type: Number, default: null },
    requiredSkills: { type: [String], default: [] },
    location: { type: String, trim: true, default: '' },
    workMode: { type: String, enum: WORK_MODE, default: 'unknown' },
    salaryMin: { type: Number, default: null },
    salaryMax: { type: Number, default: null },
    jobUrl: { type: String, trim: true, default: '' },
    normalizedJobUrl: { type: String, default: '', index: true },
    source: { type: String, enum: JOB_SOURCE, default: 'manual_link' },
    sourceJobId: { type: String, trim: true, default: '' },
    jobStatus: { type: String, enum: JOB_STATUS, default: 'unknown' },
    jobState: { type: String, enum: JOB_STATE, default: 'discovered' },
    discoveredAt: { type: Date, default: Date.now },
    lastVerifiedAt: { type: Date, default: null },
    matchScore: { type: Number, default: null, min: 0, max: 100 },
    matchExplanation: { type: String, default: '' },
    matchingSkills: { type: [String], default: [] },
    missingSkills: { type: [String], default: [] },
    applicationMethodHint: { type: String, trim: true, default: '' },
    automationPermitted: { type: Boolean, default: false },
    notes: { type: String, trim: true, default: '' },
    archivedAt: { type: Date, default: null },

    // Phase 4/5: automated discovery and auto-apply metadata.
    discoveredBy: { type: String, enum: ['manual', 'ai_auto'], default: 'manual' },
    discoveryRunId: { type: mongoose.Schema.Types.ObjectId, ref: 'DiscoveryRun', default: null },
    sourceCountry: { type: String, trim: true, default: '' }, // ISO country code the job was found in (worldwide search)
    hrEmail: { type: String, trim: true, default: '' },
    hrEmailSource: { type: String, enum: HR_EMAIL_SOURCE, default: 'none' },
    autoApplyStatus: { type: String, enum: AUTO_APPLY_STATUS, default: 'not_attempted' },
    autoApplyReason: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

jobSchema.pre('validate', function preValidate(next) {
  if (this.title) this.normalizedTitle = normalizeText(this.title);
  if (this.jobUrl) this.normalizedJobUrl = normalizeJobUrl(this.jobUrl);
  next();
});

jobSchema.index({ userId: 1, companyId: 1 });
jobSchema.index({ userId: 1, normalizedJobUrl: 1 });
jobSchema.index({ userId: 1, archivedAt: 1 });
jobSchema.index({ userId: 1, jobState: 1 });
jobSchema.index({ title: 'text', description: 'text' });

module.exports = mongoose.model('Job', jobSchema);
