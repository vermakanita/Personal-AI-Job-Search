const path = require('path');
const fs = require('fs');
const mongoose = require('mongoose');
const env = require('../config/env');
const Resume = require('../models/Resume');
const ResumeFile = require('../models/ResumeFile');

/** Creates a Resume together with its stored file; never leaves one without the other. */
async function createResumeWithFile(fields, buffer) {
  const _id = new mongoose.Types.ObjectId();
  await ResumeFile.create({ resumeId: _id, data: buffer });
  try {
    return await Resume.create({ ...fields, _id, secureFileReference: `db/${_id}`, fileSizeBytes: buffer.length });
  } catch (err) {
    await ResumeFile.deleteOne({ resumeId: _id });
    throw err;
  }
}

/** Reads a file saved under UPLOAD_DIR before files moved to MongoDB. Null if absent. */
function readLegacyFile(resume) {
  const root = path.resolve(env.UPLOAD_DIR);
  const absolutePath = path.resolve(root, resume.secureFileReference);
  if (!absolutePath.startsWith(root + path.sep) || !fs.existsSync(absolutePath)) return null;
  return fs.readFileSync(absolutePath);
}

/** Returns the resume's bytes, or null if no stored file exists. */
async function getResumeFile(resume) {
  const stored = await ResumeFile.findOne({ resumeId: resume._id });
  return stored ? stored.data : readLegacyFile(resume);
}

module.exports = { createResumeWithFile, getResumeFile, readLegacyFile };
