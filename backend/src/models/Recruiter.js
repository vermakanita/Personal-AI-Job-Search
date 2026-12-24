const mongoose = require('mongoose');
const { VERIFICATION_STATUS } = require('../utils/constants');
const { normalizeEmail } = require('../utils/normalize');

const recruiterSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
    name: { type: String, required: true, trim: true },
    designation: { type: String, trim: true, default: '' },
    email: { type: String, trim: true, default: '' },
    normalizedEmail: { type: String, default: '', index: true },
    phone: { type: String, trim: true, default: '' },
    linkedinProfile: { type: String, trim: true, default: '' },
    sourceUrl: { type: String, trim: true, default: '' },
    verificationStatus: { type: String, enum: VERIFICATION_STATUS, default: 'unverified' },
    notes: { type: String, trim: true, default: '' },
    lastContactedDate: { type: Date, default: null },
    archivedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

recruiterSchema.pre('validate', function preValidate(next) {
  if (this.email) this.normalizedEmail = normalizeEmail(this.email);
  next();
});

recruiterSchema.index({ userId: 1, companyId: 1 });
recruiterSchema.index({ userId: 1, archivedAt: 1 });

module.exports = mongoose.model('Recruiter', recruiterSchema);
