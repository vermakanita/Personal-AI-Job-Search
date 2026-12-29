const mongoose = require('mongoose');

const resumeSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    profileId: { type: mongoose.Schema.Types.ObjectId, ref: 'Profile', required: true },
    name: { type: String, required: true, trim: true },
    secureFileReference: { type: String, required: true }, // "db/<id>" (bytes in ResumeFile), or a path under UPLOAD_DIR for older uploads; never public
    originalFileName: { type: String, required: true },
    fileType: { type: String, required: true }, // mime type
    fileSizeBytes: { type: Number, required: true },
    version: { type: Number, default: 1 },
    extractedText: { type: String, default: '' },
    skills: { type: [String], default: [] },
    isPrimary: { type: Boolean, default: false },
    archivedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

resumeSchema.index({ userId: 1, profileId: 1 });

module.exports = mongoose.model('Resume', resumeSchema);
