/**
 * Historical tracker / application log importer (PRD section 11).
 *
 * Usage:
 *   npm run migrate:preview               (dry run, default input file)
 *   npm run migrate:preview -- --file=path/to/your-export.json
 *   npm run migrate:commit                (writes to the database)
 *
 * Input: a JSON array of records shaped like
 * src/scripts/data/historical-import.example.json. Put your real,
 * evidence-checked export at src/scripts/data/historical-import.json
 * (gitignored) or pass --file=<path>.
 *
 * Safety rules enforced here, straight from the PRD:
 *   - Dry-run (preview) is the default; nothing is written without --commit.
 *   - A full JSON backup of existing Companies/Jobs/Recruiters/Applications/
 *     Interviews is written before any --commit write.
 *   - Idempotent: re-running with the same input does not create duplicates
 *     (matched by a stable sourceRef).
 *   - A record whose old status string cannot be confidently mapped is
 *     never guessed - it is flagged "needsReview" and left out of the
 *     database entirely.
 *   - Draft/failed-email records are never promoted to "submitted"/"sent".
 *   - An existing application's follow-up count is never decreased, and a
 *     status already further along than the import is never regressed.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { connectDB, disconnectDB } = require('../config/db');
const User = require('../models/User');
const Profile = require('../models/Profile');
const Company = require('../models/Company');
const Job = require('../models/Job');
const Application = require('../models/Application');
const Interview = require('../models/Interview');
const { normalizeText, normalizeJobUrl } = require('../utils/normalize');

const DEFAULT_INPUT = path.join(__dirname, 'data', 'historical-import.json');
const REPORT_DIR = path.join(path.resolve(process.env.UPLOAD_DIR || 'uploads'), 'import-reports');

// Old tracker status strings -> our fixed APPLICATION_STATUS enum. Anything
// not listed here is deliberately left unmapped (see mapStatus below)
// instead of being guessed.
const STATUS_MAP = {
  draft: 'Draft',
  'ready to apply': 'Ready to Apply',
  applied: 'Applied',
  'email sent': 'Email Sent',
  'application submitted': 'Application Submitted',
  'acknowledgement received': 'Acknowledgement Received',
  'acknowledged': 'Acknowledgement Received',
  'recruiter replied': 'Recruiter Replied',
  replied: 'Recruiter Replied',
  shortlisted: 'Shortlisted',
  'assessment scheduled': 'Assessment',
  'coding assessment scheduled': 'Assessment',
  assessment: 'Assessment',
  'interview scheduled': 'Interview Scheduled',
  interviewing: 'Interviewing',
  selected: 'Selected',
  offered: 'Selected',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
  closed: 'Closed',
  'closed - no vacancy': 'Closed',
  'no vacancy': 'Closed',
  blocked: 'Blocked',
  'email failed': 'Blocked',
  'email delivery failed': 'Blocked',
  'delivery failed': 'Blocked',
  skipped: 'Skipped',
};

// Used only to decide whether an imported status is "further along" than an
// existing one, so an update never regresses a status silently.
const PROGRESS_ORDER = [
  'Draft', 'Ready to Apply', 'Applied', 'Email Sent', 'Application Submitted',
  'Acknowledgement Received', 'Recruiter Replied', 'Shortlisted', 'Assessment',
  'Interview Scheduled', 'Interviewing', 'Selected',
];
const TERMINAL_STATUSES = ['Rejected', 'Withdrawn', 'Closed', 'Blocked', 'Skipped'];

function mapStatus(raw) {
  if (!raw) return { status: null, needsReview: true, reason: 'No status given' };
  const key = normalizeText(String(raw));
  const mapped = STATUS_MAP[key];
  if (!mapped) return { status: null, needsReview: true, reason: `Unrecognized status "${raw}" - map it manually` };
  return { status: mapped, needsReview: false, reason: null };
}

function computeSourceRef(record) {
  if (record.sourceRef && record.sourceRef.trim()) return record.sourceRef.trim();
  const basis = `${normalizeText(record.company || '')}|${normalizeText(record.role || '')}|${normalizeJobUrl(record.applicationUrl || '')}`;
  return `auto:${crypto.createHash('sha1').update(basis).digest('hex')}`;
}

function progressRank(status) {
  const idx = PROGRESS_ORDER.indexOf(status);
  return idx === -1 ? -1 : idx;
}

async function backupExisting(userId) {
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  const Recruiter = require('../models/Recruiter');
  const [companies, jobs, recruiters, applications, interviews] = await Promise.all([
    Company.find({ userId }).lean(),
    Job.find({ userId }).lean(),
    Recruiter.find({ userId }).lean(),
    Application.find({ userId }).lean(),
    Interview.find({ userId }).lean(),
  ]);
  const backupPath = path.join(REPORT_DIR, `backup-${Date.now()}.json`);
  fs.writeFileSync(backupPath, JSON.stringify({ companies, jobs, recruiters, applications, interviews }, null, 2));
  return backupPath;
}

async function findOrCreateCompany(userId, name, { commit }) {
  const normalizedName = normalizeText(name);
  let company = await Company.findOne({ userId, normalizedName });
  if (!company && commit) {
    company = await Company.create({ userId, name: name.trim(), verificationStatus: 'unverified', sourceUrl: '', notes: 'Created by historical import.' });
  }
  return company;
}

async function findOrCreateJob(userId, companyId, record, { commit }) {
  const normalizedUrl = normalizeJobUrl(record.applicationUrl || '');
  const normalizedTitle = normalizeText(record.role || '');
  let job = null;
  if (normalizedUrl) job = await Job.findOne({ userId, normalizedJobUrl: normalizedUrl });
  if (!job && companyId) job = await Job.findOne({ userId, companyId, normalizedTitle });

  if (!job && commit) {
    job = await Job.create({
      userId,
      companyId,
      title: record.role || 'Unknown role',
      jobUrl: record.applicationUrl || '',
      source: 'manual_link',
      jobStatus: 'unknown',
      jobState: 'applied',
      requiredExperienceMin: null,
      requiredExperienceMax: null,
      notes: 'Created by historical import.',
    });
  }
  return job;
}

/**
 * Core import logic, independent of the CLI and of DB connection
 * lifecycle, so it can be exercised directly in tests against whatever
 * mongoose connection is already open (e.g. mongodb-memory-server).
 *
 * @param {object} opts
 * @param {string} opts.inputPath - absolute path to the input JSON file
 * @param {boolean} opts.commit - false (default) previews only
 * @param {boolean} [opts.writeReportFile] - write the report/backup to disk (default true)
 */
async function runImport({ inputPath, commit = false, writeReportFile = true }) {
  if (!fs.existsSync(inputPath)) {
    throw new Error(`Input file not found: ${inputPath}. Copy historical-import.example.json, fill it in with verified data, then re-run.`);
  }

  const records = JSON.parse(fs.readFileSync(inputPath, 'utf8')).filter((r) => !r._comment);

  const user = await User.findOne().sort({ createdAt: 1 });
  if (!user) {
    throw new Error('No user account exists yet. Register via POST /api/auth/register first.');
  }
  const profile = await Profile.findOne({ userId: user._id });

  const report = { imported: [], updated: [], skipped: [], duplicate: [], needsReview: [] };
  let backupPath = null;
  if (commit) backupPath = await backupExisting(user._id);

  for (const record of records) {
    if (!record.company || !record.role) {
      report.skipped.push({ record, reason: 'Missing required field: company and role are both required.' });
      continue;
    }

    const sourceRef = computeSourceRef(record);
    const { status, needsReview, reason } = mapStatus(record.applicationStatus);

    const existing = await Application.findOne({ userId: user._id, importedFrom: sourceRef });

    if (needsReview) {
      report.needsReview.push({ sourceRef, record, reason });
      continue;
    }

    if (existing) {
      const importedFollowUps = Math.min(Math.max(Number(record.followUpsUsed) || 0, 0), 2);
      const willChange =
        existing.notes !== (record.notes || existing.notes) ||
        importedFollowUps > existing.followUpCount ||
        (progressRank(status) > progressRank(existing.status) && !TERMINAL_STATUSES.includes(existing.status));

      if (!willChange) {
        report.duplicate.push({ sourceRef, applicationId: existing._id });
        continue;
      }

      report.updated.push({ sourceRef, applicationId: existing._id, from: existing.status, importedStatus: status });
      if (!commit) continue;

      // Rule: never decrease a follow-up count, never regress a status that
      // is already terminal or further along than the import.
      existing.followUpCount = Math.max(existing.followUpCount, importedFollowUps);
      if (progressRank(status) > progressRank(existing.status) && !TERMINAL_STATUSES.includes(existing.status)) {
        existing.status = status;
        existing.statusHistory.push({ status, note: 'Updated by historical import', changedAt: new Date() });
      }
      if (record.notes) existing.notes = record.notes;
      if (record.evidence) existing.evidence = record.evidence;
      await existing.save();
      continue;
    }

    // New record.
    report.imported.push({ sourceRef, company: record.company, role: record.role, status });
    if (!commit) continue;

    const company = await findOrCreateCompany(user._id, record.company, { commit });
    const job = await findOrCreateJob(user._id, company._id, record, { commit });

    const application = await Application.create({
      userId: user._id,
      profileId: profile._id,
      jobId: job._id,
      companyId: company._id,
      status,
      statusHistory: [{ status, note: 'Imported from historical tracker', changedAt: new Date() }],
      applicationMethod: record.applicationMethod || 'manual',
      applicationUrl: record.applicationUrl || '',
      appliedAt: record.appliedDate ? new Date(record.appliedDate) : null,
      followUpCount: Math.min(Math.max(Number(record.followUpsUsed) || 0, 0), 2),
      nextFollowUpAt: record.nextFollowUp ? new Date(record.nextFollowUp) : null,
      notes: record.notes || '',
      evidence: record.evidence || '',
      source: 'historical_import',
      importedFrom: sourceRef,
    });

    if (record.interviewDate) {
      await Interview.create({
        userId: user._id,
        applicationId: application._id,
        companyId: company._id,
        round: 1,
        interviewDate: new Date(record.interviewDate),
        status: 'scheduled',
        outcome: 'pending',
        notes: 'Created by historical import - verify date/status against source evidence.',
      });
    }
  }

  const summary = {
    inputFile: inputPath,
    mode: commit ? 'commit' : 'preview',
    backupPath,
    counts: {
      imported: report.imported.length,
      updated: report.updated.length,
      duplicate: report.duplicate.length,
      skipped: report.skipped.length,
      needsReview: report.needsReview.length,
    },
    report,
  };

  if (writeReportFile) {
    fs.mkdirSync(REPORT_DIR, { recursive: true });
    summary.reportPath = path.join(REPORT_DIR, `report-${commit ? 'commit' : 'preview'}-${Date.now()}.json`);
    fs.writeFileSync(summary.reportPath, JSON.stringify(summary, null, 2));
  }

  return summary;
}

async function runCli() {
  const args = process.argv.slice(2);
  const commit = args.includes('--commit');
  const fileArg = args.find((a) => a.startsWith('--file='));
  const inputPath = fileArg ? path.resolve(fileArg.split('=')[1]) : DEFAULT_INPUT;

  await connectDB();
  const summary = await runImport({ inputPath, commit });

  console.log(`\n[migrate] Mode: ${summary.mode}`);
  console.log('[migrate] Counts:', summary.counts);
  if (summary.backupPath) console.log(`[migrate] Backup written to: ${summary.backupPath}`);
  if (summary.reportPath) console.log(`[migrate] Full report written to: ${summary.reportPath}`);
  if (summary.counts.needsReview > 0) {
    console.log(`[migrate] ${summary.counts.needsReview} record(s) need manual review before they can be imported - see the report for details.`);
  }
  if (!commit) {
    console.log('[migrate] This was a preview. Re-run with --commit to write these changes.');
  }

  await disconnectDB();
}

module.exports = { runImport, mapStatus, computeSourceRef };

if (require.main === module) {
  runCli().catch(async (err) => {
    console.error('[migrate] failed', err);
    await disconnectDB();
    process.exit(1);
  });
}
