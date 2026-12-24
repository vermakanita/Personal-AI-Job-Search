// Central enum lists so models, validators, controllers, and tests agree on one spelling.

const JOB_STATUS = ['active', 'expired', 'unknown'];

const JOB_STATE = ['discovered', 'saved', 'ignored', 'applied', 'not_relevant', 'archived'];

const WORK_MODE = ['onsite', 'hybrid', 'remote', 'unknown'];

const JOB_SOURCE = ['company_career_page', 'job_board', 'manual_link', 'email_alert', 'linkedin', 'referral', 'other'];

const VERIFICATION_STATUS = ['unverified', 'verified', 'invalid'];

const APPLICATION_STATUS = [
  'Draft',
  'Ready to Apply',
  'Applied',
  'Email Sent',
  'Application Submitted',
  'Acknowledgement Received',
  'Recruiter Replied',
  'Shortlisted',
  'Assessment',
  'Interview Scheduled',
  'Interviewing',
  'Selected',
  'Rejected',
  'Withdrawn',
  'Closed',
  'Blocked',
  'Skipped',
];

// Statuses after which follow-ups must stop automatically (PRD 5.9, rule 5).
const FOLLOW_UP_STOP_STATUSES = [
  'Recruiter Replied',
  'Shortlisted',
  'Assessment',
  'Interview Scheduled',
  'Interviewing',
  'Selected',
  'Rejected',
  'Withdrawn',
  'Closed',
  'Blocked',
  'Skipped',
];

// Statuses that precede a recruiter reply / interview being scheduled - used
// to decide whether an automatic status bump is "forward progress" (allowed)
// or would regress an already-further-along / terminal status (never done).
const APPLICATION_PROGRESS_ORDER = [
  'Draft',
  'Ready to Apply',
  'Applied',
  'Email Sent',
  'Application Submitted',
  'Acknowledgement Received',
  'Recruiter Replied',
  'Shortlisted',
  'Assessment',
  'Interview Scheduled',
  'Interviewing',
  'Selected',
];

const APPLICATION_METHOD = ['career_page', 'email', 'referral', 'job_board', 'manual'];

const MAX_FOLLOW_UPS = 2;

const EMAIL_DIRECTION = ['sent', 'received'];

// 'follow_up', 'reply' and 'interview' are kept for Phase 1 backward
// compatibility (existing records/tests use them); the rest are the
// granular PRD Phase 2 categories.
const EMAIL_TYPE = [
  'application',
  'follow_up',
  'follow_up_1',
  'follow_up_2',
  'recruiter_reply',
  'interview_invitation',
  'interview_confirmation',
  'reply',
  'interview',
  'other',
];

const EMAIL_STATUS = ['draft', 'queued', 'sent', 'failed', 'received', 'unknown'];

// Whether an inbound/outbound Gmail message was confidently linked to one of
// our applications during sync, or needs the user to link it manually.
const EMAIL_MATCH_STATUS = ['matched', 'unmatched'];

// AI's best guess at what a recruiter reply means. Never guessed without AI
// configured; stays 'pending_review' whenever the model itself is unsure
// (PRD Phase 2 section 7: "uncertain classifications must remain Pending Review").
const REPLY_CLASSIFICATION = [
  'unclassified',
  'informational',
  'interview_invitation',
  'rejection',
  'assessment',
  'pending_review',
  'other',
];

const INTERVIEW_TYPE = ['HR', 'technical', 'managerial', 'coding', 'assignment', 'other'];

const INTERVIEW_MODE = ['online', 'offline', 'phone'];

const INTERVIEW_STATUS = ['scheduled', 'completed', 'rescheduled', 'cancelled', 'no_show'];

const INTERVIEW_OUTCOME = ['pending', 'next_round', 'selected', 'rejected', 'on_hold'];

const QUESTION_DIFFICULTY = ['easy', 'medium', 'hard'];

const REMINDER_RELATED_TYPE = ['job', 'application', 'interview', 'recruiter', 'company', 'resume', 'custom'];

const REMINDER_PRIORITY = ['low', 'medium', 'high'];

const REMINDER_STATUS = ['pending', 'completed', 'dismissed', 'snoozed'];

const NOTIFICATION_TYPE = ['in_app', 'email'];

const ACTIVITY_SOURCE = ['user', 'ai', 'integration', 'system'];

const INTEGRATION_PROVIDER = ['gmail', 'google_oauth'];

const INTEGRATION_STATUS = ['not_connected', 'connected', 'expired', 'error'];

// Phase 4/5: automated job discovery and auto-apply.
const JOB_DISCOVERY_PROVIDER = ['adzuna'];

// Where (if anywhere) a usable HR/recruiter email was found for an
// auto-discovered job - never 'guessed'; only real, observed sources.
const HR_EMAIL_SOURCE = ['none', 'job_description', 'company_career_page'];

// Outcome of the auto-apply attempt for one auto-discovered job. Distinct
// statuses so "we chose not to apply" is never conflated with "we tried and
// failed" (same non-negotiable principle as Application statuses).
const AUTO_APPLY_STATUS = [
  'not_attempted', // not matched well enough yet, or automation is off
  'applied',
  'blocked_no_email', // no genuine HR email found - never guessed, handed to the user instead
  'skipped_duplicate', // an application already exists for this job
  'skipped_low_match', // match score below the configured threshold
  'skipped_cap_reached', // the daily send cap was already hit this run
  'failed', // the Gmail send itself failed
];

const DISCOVERY_RUN_STATUS = ['running', 'completed', 'failed'];

module.exports = {
  JOB_STATUS,
  JOB_STATE,
  WORK_MODE,
  JOB_SOURCE,
  VERIFICATION_STATUS,
  APPLICATION_STATUS,
  FOLLOW_UP_STOP_STATUSES,
  APPLICATION_METHOD,
  MAX_FOLLOW_UPS,
  EMAIL_DIRECTION,
  EMAIL_TYPE,
  EMAIL_STATUS,
  EMAIL_MATCH_STATUS,
  REPLY_CLASSIFICATION,
  APPLICATION_PROGRESS_ORDER,
  INTERVIEW_TYPE,
  INTERVIEW_MODE,
  INTERVIEW_STATUS,
  INTERVIEW_OUTCOME,
  QUESTION_DIFFICULTY,
  REMINDER_RELATED_TYPE,
  REMINDER_PRIORITY,
  REMINDER_STATUS,
  NOTIFICATION_TYPE,
  ACTIVITY_SOURCE,
  INTEGRATION_PROVIDER,
  INTEGRATION_STATUS,
  JOB_DISCOVERY_PROVIDER,
  HR_EMAIL_SOURCE,
  AUTO_APPLY_STATUS,
  DISCOVERY_RUN_STATUS,
};
