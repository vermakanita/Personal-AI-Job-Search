const EmailLog = require('../models/EmailLog');
const Recruiter = require('../models/Recruiter');
const Application = require('../models/Application');
const integrationTokenService = require('./integrationTokenService');
const gmailService = require('./gmailService');
const aiEmailDraftService = require('./aiEmailDraftService');
const { handleRecruiterReply } = require('./replyHandlingService');
const { normalizeEmail } = require('../utils/normalize');

const INITIAL_SYNC_WINDOW_DAYS = 30;

function extractEmailAddress(headerValue) {
  const match = (headerValue || '').match(/<([^>]+)>/);
  return normalizeEmail(match ? match[1] : headerValue);
}

/**
 * Finds which application (if any) a Gmail message belongs to, trying the
 * most reliable signal first (PRD Phase 2 §6):
 *   1. an existing EmailLog with the same Gmail thread - the conversation we
 *      already know about continues here;
 *   2. the sender/recipient's email address matches a known Recruiter, in
 *      which case we use that recruiter's most recent live application.
 * Returns { applicationId, recruiterId } with nulls when nothing matches -
 * never a guess (PRD Phase 2 §6: "If an email cannot be confidently matched
 * ... place it in an Unmatched Emails section").
 */
async function matchMessage({ userId, message, direction, ownAccountEmail }) {
  if (message.threadId) {
    const priorInThread = await EmailLog.findOne({ userId, gmailThreadId: message.threadId, applicationId: { $ne: null } }).sort({ createdAt: -1 });
    if (priorInThread) return { applicationId: priorInThread.applicationId, recruiterId: priorInThread.recruiterId };
  }

  const counterpartEmail = direction === 'sent' ? extractEmailAddress(message.to) : extractEmailAddress(message.from);
  if (!counterpartEmail || counterpartEmail === normalizeEmail(ownAccountEmail || '')) return { applicationId: null, recruiterId: null };

  const recruiter = await Recruiter.findOne({ userId, normalizedEmail: counterpartEmail, archivedAt: null });
  if (!recruiter) return { applicationId: null, recruiterId: null };

  const application = await Application.findOne({ userId, recruiterIds: recruiter._id, archivedAt: null }).sort({ updatedAt: -1 });
  if (application) return { applicationId: application._id, recruiterId: recruiter._id };

  const anyAppForCompany = await Application.findOne({ userId, companyId: recruiter.companyId, archivedAt: null }).sort({ updatedAt: -1 });
  return { applicationId: anyAppForCompany?._id || null, recruiterId: recruiter._id };
}

async function fetchCandidateMessageIds({ userId, oauth2Client, sinceDate, ownAccountEmail }) {
  const dateQuery = `after:${Math.floor(sinceDate.getTime() / 1000)}`;
  const idsByMessageId = new Map();

  // 1. New messages in threads we already track. Gmail's search `q` has no
  // `threadId:` operator, so this must go through threads.get, not a search.
  const knownThreadIds = await EmailLog.distinct('gmailThreadId', { userId, gmailThreadId: { $ne: '' } });
  for (const threadId of knownThreadIds) {
    const threadMatches = await gmailService.listThreadMessageIds(oauth2Client, threadId).catch(() => []);
    threadMatches.forEach((m) => idsByMessageId.set(m.id, m));
  }

  // 2. New messages from/to any recruiter we already have on file.
  // Never search on the connected account's own address: since every
  // message in the mailbox has the owner as sender or recipient by
  // definition, that would turn this into "import everything" - exactly
  // what PRD Phase 2 §6 says not to do. (A recruiter record ever ending up
  // equal to the owner's own address is itself a data-entry mistake, not a
  // real recruiter - skip it here rather than trust it.)
  const normalizedOwnEmail = normalizeEmail(ownAccountEmail || '');
  const recruiterEmails = (await Recruiter.distinct('normalizedEmail', { userId, normalizedEmail: { $ne: '' }, archivedAt: null })).filter(
    (e) => e !== normalizedOwnEmail
  );
  if (recruiterEmails.length > 0) {
    const addressClause = recruiterEmails.map((e) => `from:${e} OR to:${e}`).join(' OR ');
    const query = `${dateQuery} (${addressClause})`;
    const matches = await gmailService.listMessageIds(oauth2Client, { query, maxResults: 100 }).catch(() => []);
    matches.forEach((m) => idsByMessageId.set(m.id, m));
  }

  return [...idsByMessageId.values()];
}

/**
 * Runs one sync pass for a user's connected Gmail account. Only looks at
 * messages tied to a thread we already track or a recruiter address we
 * already know (PRD Phase 2 §6: "Do not import every unrelated personal
 * email"). Idempotent: a Gmail message already recorded (by gmailMessageId)
 * is always skipped (enforced by EmailLog's unique index too).
 */
async function runSyncForUser(userId) {
  const { oauth2Client, account } = await integrationTokenService.getConnectedClient(userId);

  const summary = { fetched: 0, created: 0, matched: 0, unmatched: 0, skippedDuplicates: 0 };

  try {
    const sinceDate = account.lastSyncAt || new Date(Date.now() - INITIAL_SYNC_WINDOW_DAYS * 86400000);
    const candidates = await fetchCandidateMessageIds({ userId, oauth2Client, sinceDate, ownAccountEmail: account.accountEmail });
    summary.fetched = candidates.length;

    for (const candidate of candidates) {
      const exists = await EmailLog.findOne({ userId, gmailMessageId: candidate.id }).lean();
      if (exists) {
        summary.skippedDuplicates += 1;
        continue;
      }

      const message = await gmailService.getMessage(oauth2Client, candidate.id);
      const direction = message.labelIds.includes('SENT') ? 'sent' : 'received';
      const { applicationId, recruiterId } = await matchMessage({ userId, message, direction, ownAccountEmail: account.accountEmail });

      const emailLog = await EmailLog.create({
        userId,
        applicationId,
        recruiterId,
        direction,
        from: message.from,
        to: message.to,
        subject: message.subject,
        body: message.body,
        status: direction === 'sent' ? 'sent' : 'received',
        sentAt: direction === 'sent' ? message.internalDate : null,
        receivedAt: direction === 'received' ? message.internalDate : null,
        gmailMessageId: message.id,
        gmailThreadId: message.threadId,
        matchStatus: applicationId ? 'matched' : 'unmatched',
        syncedAt: new Date(),
        source: 'gmail_sync',
      });
      summary.created += 1;

      if (applicationId) {
        summary.matched += 1;
        if (direction === 'received') {
          const application = await Application.findById(applicationId);
          if (application) {
            await handleRecruiterReply({ userId, application, reason: 'Recruiter reply detected by Gmail sync' });
            // Best-effort classification - never blocks the sync, never
            // guesses when AI isn't configured or is unsure (stays 'pending_review'/'unclassified').
            emailLog.replyClassification = await aiEmailDraftService.classifyReply(message.body).catch(() => 'unclassified');
            await emailLog.save();
          }
        }
      } else {
        summary.unmatched += 1;
      }
    }

    await integrationTokenService.markSynced(userId);
  } catch (err) {
    await integrationTokenService.markError(userId, err.message || 'Gmail sync failed');
    throw err;
  }

  return summary;
}

module.exports = { runSyncForUser, matchMessage };
