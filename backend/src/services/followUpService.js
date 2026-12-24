const { MAX_FOLLOW_UPS, FOLLOW_UP_STOP_STATUSES } = require('../utils/constants');
const ApiError = require('../utils/ApiError');

/**
 * Follow-up policy, enforced here on the server so no client request path
 * can bypass it (PRD 5.9, rule 5.1.5, non-negotiable #5).
 *
 * Every attempt - sent or failed - consumes one of the 2 allowed follow-ups.
 * This is deliberate: if a failed send did not count, a retry loop could
 * keep firing emails at a recruiter indefinitely, which is exactly the
 * "accidental duplicate messages" the PRD (5.9 rule 7) warns against.
 * A failed attempt is still visibly distinct from a sent one in
 * followUpHistory/EmailLog - it is never reported as "sent".
 */
function canSendFollowUp(application) {
  if (application.followUpsPaused) {
    return { allowed: false, reason: 'Follow-ups are paused for this application.' };
  }
  if (FOLLOW_UP_STOP_STATUSES.includes(application.status)) {
    return { allowed: false, reason: `Follow-ups stop automatically once status is "${application.status}".` };
  }
  if (application.followUpCount >= MAX_FOLLOW_UPS) {
    return { allowed: false, reason: `Maximum of ${MAX_FOLLOW_UPS} follow-ups already used for this application.` };
  }
  return { allowed: true, reason: null };
}

/**
 * Records one follow-up attempt against the cap. Throws if the attempt is
 * not allowed - callers must check canSendFollowUp first, but this acts as
 * the final backend gate regardless of what the UI already checked.
 */
function applyFollowUpAttempt(application, { status, failureReason = '', emailLogId = null }) {
  const check = canSendFollowUp(application);
  if (!check.allowed) {
    throw ApiError.conflict(check.reason);
  }

  const attemptNumber = application.followUpCount + 1;
  application.followUpHistory.push({
    attemptNumber,
    sentAt: new Date(),
    status,
    failureReason: status === 'failed' ? failureReason : '',
    emailLogId,
  });
  application.followUpCount = attemptNumber;
  application.lastFollowUpAt = new Date();
  // A used attempt - successful or not - clears the "next" date; a new one
  // must be set explicitly (PRD 5.9 rule 8: next follow-up date is editable,
  // never auto-rescheduled blindly).
  application.nextFollowUpAt = null;

  return application;
}

/**
 * Called whenever an application's status changes, or a recruiter reply is
 * logged, to stop future follow-ups per PRD 5.9 rule 5.
 */
function stopFollowUpsIfNeeded(application, { reason = '' } = {}) {
  if (FOLLOW_UP_STOP_STATUSES.includes(application.status)) {
    application.followUpsPaused = true;
    application.nextFollowUpAt = null;
    if (reason) application.closedReason = application.closedReason || reason;
    return true;
  }
  return false;
}

module.exports = { canSendFollowUp, applyFollowUpAttempt, stopFollowUpsIfNeeded };
