/**
 * Copies resume files from local disk (UPLOAD_DIR) into MongoDB, so resumes
 * uploaded before files moved to the database also work on a deployed host.
 * Safe to re-run: already-copied files are skipped, local files are kept.
 */
const { connectDB, disconnectDB } = require('../config/db');
const Resume = require('../models/Resume');
const ResumeFile = require('../models/ResumeFile');
const { readLegacyFile } = require('../services/resumeStorageService');

async function run() {
  await connectDB();
  const counts = { copied: 0, alreadyStored: 0, missing: 0 };
  for (const resume of await Resume.find({})) {
    if (await ResumeFile.exists({ resumeId: resume._id })) {
      counts.alreadyStored += 1;
      continue;
    }
    const data = readLegacyFile(resume);
    if (!data) {
      counts.missing += 1;
      console.warn(`[migrate-resumes] no local file for "${resume.name}" (${resume._id})`);
      continue;
    }
    await ResumeFile.create({ resumeId: resume._id, data });
    counts.copied += 1;
  }
  console.log('[migrate-resumes] done', counts);
}

run()
  .catch((err) => {
    console.error('[migrate-resumes] failed:', err.message);
    process.exitCode = 1;
  })
  .finally(disconnectDB);
