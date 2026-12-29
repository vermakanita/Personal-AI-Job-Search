const mongoose = require('mongoose');

// The resume file's bytes, kept in MongoDB rather than on local disk so they
// survive hosts with an ephemeral filesystem. Separate from Resume so that
// listing resumes never loads file contents.
const resumeFileSchema = new mongoose.Schema(
  {
    resumeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Resume', required: true, unique: true },
    data: { type: Buffer, required: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('ResumeFile', resumeFileSchema);
