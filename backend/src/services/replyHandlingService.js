const { bumpStatusForward } = require('./statusProgressService');
const { logActivity } = require('./activityLogService');

/**
 * Applies the non-negotiable consequences of a recruiter reply (PRD Phase 2
 * §7 / Phase 1 §5.9 rule 5), whether the reply was logged manually or found
 * by Gmail sync:
 *   - pause future automated follow-ups immediately
 *   - move the status forward to "Recruiter Replied" (never regress an
 *     already-further-along or terminal status)
 *   - never assume the reply means shortlisted/rejected/etc. - that is a
 *     separate, AI-assisted, non-authoritative classification, not a status.
 */
async function handleRecruiterReply({ userId, application, reason = 'Recruiter reply received' }) {
  let changed = false;

  if (!application.followUpsPaused) {
    application.followUpsPaused = true;
    changed = true;
  }

  const statusBumped = bumpStatusForward(application, 'Recruiter Replied', reason);
  changed = changed || statusBumped;

  if (changed) {
    await application.save();
    await logActivity({
      userId,
      entityType: 'application',
      entityId: application._id,
      action: 'recruiter_reply_detected',
      newValue: { reason, statusBumped },
    });
  }

  return { changed, statusBumped };
}

module.exports = { handleRecruiterReply };
