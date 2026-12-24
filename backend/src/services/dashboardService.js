const mongoose = require('mongoose');
const Job = require('../models/Job');
const Application = require('../models/Application');
const EmailLog = require('../models/EmailLog');
const Interview = require('../models/Interview');
const Reminder = require('../models/Reminder');
const ActivityLog = require('../models/ActivityLog');
const { APPLICATION_STATUS, FOLLOW_UP_STOP_STATUSES } = require('../utils/constants');

// Threshold used for "jobs matching my profile" - a job counts as a match
// once its AI match score reaches this. Documented assumption (PRD gives no
// exact cutoff); configurable later via Settings if needed.
const MATCH_SCORE_THRESHOLD = 60;

const SUBMITTED_STATUSES = APPLICATION_STATUS.filter((s) => s !== 'Draft' && s !== 'Ready to Apply');
const PENDING_STATUSES = ['Applied', 'Email Sent', 'Application Submitted', 'Acknowledgement Received'];
const CLOSED_OR_BLOCKED_STATUSES = ['Closed', 'Blocked'];

function uid(userId) {
  return new mongoose.Types.ObjectId(userId);
}

async function getSummary(userId, { from, to } = {}) {
  const userObjectId = uid(userId);
  const rangeFilter = {};
  if (from) rangeFilter.$gte = new Date(from);
  if (to) rangeFilter.$lte = new Date(to);
  const hasRange = Boolean(from || to);

  const [
    jobsDiscoveredTotal,
    jobsMatchingTotal,
    jobsSavedTotal,
    applicationsSubmittedTotal,
    applicationsPendingTotal,
    applicationsShortlistedTotal,
    applicationsRejectedTotal,
    applicationsClosedOrBlockedTotal,
    interviewsScheduledTotal,
    followUpsDueTotal,
    statusBreakdownRaw,
    jobsBySourceRaw,
    jobsByRoleRaw,
    emailsSentApplicationIds,
    emailsReceivedApplicationIds,
    jobsDiscoveredInRange,
    applicationsCreatedInRange,
  ] = await Promise.all([
    Job.countDocuments({ userId: userObjectId, archivedAt: null }),
    Job.countDocuments({ userId: userObjectId, archivedAt: null, matchScore: { $gte: MATCH_SCORE_THRESHOLD } }),
    Job.countDocuments({ userId: userObjectId, archivedAt: null, jobState: 'saved' }),
    Application.countDocuments({ userId: userObjectId, archivedAt: null, status: { $in: SUBMITTED_STATUSES } }),
    Application.countDocuments({ userId: userObjectId, archivedAt: null, status: { $in: PENDING_STATUSES } }),
    Application.countDocuments({ userId: userObjectId, archivedAt: null, status: 'Shortlisted' }),
    Application.countDocuments({ userId: userObjectId, archivedAt: null, status: 'Rejected' }),
    Application.countDocuments({ userId: userObjectId, archivedAt: null, status: { $in: CLOSED_OR_BLOCKED_STATUSES } }),
    Interview.countDocuments({ userId: userObjectId, status: 'scheduled' }),
    Application.countDocuments({
      userId: userObjectId,
      archivedAt: null,
      followUpsPaused: false,
      followUpCount: { $lt: 2 },
      status: { $nin: FOLLOW_UP_STOP_STATUSES },
      nextFollowUpAt: { $ne: null, $lte: new Date() },
    }),
    Application.aggregate([
      { $match: { userId: userObjectId, archivedAt: null } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Job.aggregate([
      { $match: { userId: userObjectId, archivedAt: null } },
      { $group: { _id: '$source', count: { $sum: 1 } } },
    ]),
    Job.aggregate([
      { $match: { userId: userObjectId, archivedAt: null } },
      { $group: { _id: '$normalizedTitle', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 10 },
    ]),
    EmailLog.distinct('applicationId', { userId: userObjectId, direction: 'sent', status: 'sent' }),
    EmailLog.distinct('applicationId', { userId: userObjectId, direction: 'received' }),
    hasRange
      ? Job.countDocuments({ userId: userObjectId, archivedAt: null, discoveredAt: rangeFilter })
      : Job.countDocuments({ userId: userObjectId, archivedAt: null, discoveredAt: { $gte: new Date(Date.now() - 30 * 86400000) } }),
    hasRange
      ? Application.countDocuments({ userId: userObjectId, archivedAt: null, createdAt: rangeFilter })
      : Application.countDocuments({ userId: userObjectId, archivedAt: null, createdAt: { $gte: new Date(Date.now() - 30 * 86400000) } }),
  ]);

  const receivedSet = new Set(emailsReceivedApplicationIds.map(String));
  const emailsAwaitingResponseTotal = emailsSentApplicationIds.filter((id) => !receivedSet.has(String(id))).length;

  const statusBreakdown = {};
  APPLICATION_STATUS.forEach((s) => {
    statusBreakdown[s] = 0;
  });
  statusBreakdownRaw.forEach((row) => {
    statusBreakdown[row._id] = row.count;
  });

  return {
    jobs: {
      discoveredTotal: jobsDiscoveredTotal,
      matchingTotal: jobsMatchingTotal,
      savedTotal: jobsSavedTotal,
      discoveredInRange: jobsDiscoveredInRange,
      bySource: jobsBySourceRaw.map((r) => ({ source: r._id, count: r.count })),
      byRole: jobsByRoleRaw.map((r) => ({ title: r._id, count: r.count })),
    },
    applications: {
      submittedTotal: applicationsSubmittedTotal,
      pendingTotal: applicationsPendingTotal,
      shortlistedTotal: applicationsShortlistedTotal,
      rejectedTotal: applicationsRejectedTotal,
      closedOrBlockedTotal: applicationsClosedOrBlockedTotal,
      createdInRange: applicationsCreatedInRange,
      statusBreakdown,
    },
    interviews: {
      scheduledTotal: interviewsScheduledTotal,
    },
    followUps: {
      dueTotal: followUpsDueTotal,
    },
    emails: {
      awaitingResponseTotal: emailsAwaitingResponseTotal,
    },
    matchScoreThreshold: MATCH_SCORE_THRESHOLD,
    range: { from: from || null, to: to || null, usedDefault: !hasRange },
    lastDataSyncAt: null, // No live integrations yet (Gmail/AI are Phase 2/3) - never fake this.
  };
}

async function getRecentActivity(userId, limit = 20) {
  return ActivityLog.find({ userId: uid(userId) }).sort({ performedAt: -1 }).limit(limit).lean();
}

async function getUpcoming(userId) {
  const userObjectId = uid(userId);
  const now = new Date();
  const horizon = new Date(now.getTime() + 14 * 86400000);

  const [upcomingInterviews, upcomingReminders, followUpsDue] = await Promise.all([
    Interview.find({ userId: userObjectId, status: 'scheduled', interviewDate: { $gte: now, $lte: horizon } })
      .sort({ interviewDate: 1 })
      .populate('applicationId', 'status')
      .populate('companyId', 'name')
      .lean(),
    Reminder.find({ userId: userObjectId, status: 'pending', reminderAt: { $lte: horizon } })
      .sort({ reminderAt: 1 })
      .lean(),
    Application.find({
      userId: userObjectId,
      archivedAt: null,
      followUpsPaused: false,
      followUpCount: { $lt: 2 },
      status: { $nin: FOLLOW_UP_STOP_STATUSES },
      nextFollowUpAt: { $ne: null, $lte: horizon },
    })
      .sort({ nextFollowUpAt: 1 })
      .populate('companyId', 'name')
      .populate('jobId', 'title')
      .lean(),
  ]);

  return { upcomingInterviews, upcomingReminders, followUpsDue };
}

module.exports = { getSummary, getRecentActivity, getUpcoming, MATCH_SCORE_THRESHOLD };
