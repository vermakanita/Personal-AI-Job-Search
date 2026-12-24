const mongoose = require('mongoose');
const { VERIFICATION_STATUS } = require('../utils/constants');
const { normalizeText } = require('../utils/normalize');

const companySchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, trim: true },
    normalizedName: { type: String, required: true },
    website: { type: String, trim: true, default: '' },
    careerPage: { type: String, trim: true, default: '' },
    linkedinUrl: { type: String, trim: true, default: '' },
    industry: { type: String, trim: true, default: '' },
    location: { type: String, trim: true, default: '' },
    companySize: { type: String, trim: true, default: '' },
    notes: { type: String, trim: true, default: '' },
    sourceUrl: { type: String, trim: true, default: '' },
    verificationStatus: { type: String, enum: VERIFICATION_STATUS, default: 'unverified' },
    archivedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

companySchema.pre('validate', function preValidate(next) {
  if (this.name) this.normalizedName = normalizeText(this.name);
  next();
});

companySchema.index({ userId: 1, normalizedName: 1 }, { unique: true });
companySchema.index({ userId: 1, archivedAt: 1 });

module.exports = mongoose.model('Company', companySchema);
