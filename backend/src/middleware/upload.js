const multer = require('multer');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document', // .docx
]);

// Memory storage: the controller saves the bytes to MongoDB (see resumeStorageService).
const resumeUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MAX_UPLOAD_MB * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      return cb(ApiError.badRequest('Only PDF and DOCX resumes are accepted.'));
    }
    cb(null, true);
  },
});

const JOB_POSTING_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'application/pdf']);

// Memory storage: a job-post screenshot/PDF is only ever read once to extract
// text from, then discarded - nothing here needs to persist to disk.
const jobPostingUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MAX_UPLOAD_MB * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!JOB_POSTING_MIME_TYPES.has(file.mimetype)) {
      return cb(ApiError.badRequest('Only a PNG/JPEG/WEBP screenshot or a PDF is accepted for a job post.'));
    }
    cb(null, true);
  },
});

module.exports = { resumeUpload, jobPostingUpload };
