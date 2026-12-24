const { APPLICATION_PROGRESS_ORDER, FOLLOW_UP_STOP_STATUSES } = require('../utils/constants');

function progressRank(status) {
  const idx = APPLICATION_PROGRESS_ORDER.indexOf(status);
  return idx === -1 ? -1 : idx;
}

/**
 * Moves an application's status forward to newStatus only if that is
 * genuine forward progress - never regresses a status that is already
 * further along, and never touches a terminal status (Rejected/Withdrawn/
 * Closed/Blocked/Skipped). Used for both "interview scheduled" and
 * "recruiter replied" auto-bumps so the two behave identically.
 */
function bumpStatusForward(application, newStatus, note) {
  if (FOLLOW_UP_STOP_STATUSES.includes(application.status) && application.status !== newStatus) {
    // Already further along (or terminal) - a reply/interview being
    // detected later must not drag the status backward.
    if (progressRank(newStatus) <= progressRank(application.status)) return false;
  }
  if (progressRank(newStatus) > progressRank(application.status)) {
    application.status = newStatus;
    application.statusHistory.push({ status: newStatus, note, changedAt: new Date() });
    return true;
  }
  return false;
}

module.exports = { progressRank, bumpStatusForward };
