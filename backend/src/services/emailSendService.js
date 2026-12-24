const EmailLog = require('../models/EmailLog');
const ApiError = require('../utils/ApiError');
const integrationTokenService = require('./integrationTokenService');
const gmailService = require('./gmailService');
const { logActivity } = require('./activityLogService');

/** Returns a connected Gmail client, or null if Gmail just isn't connected. */
async function tryGetConnectedClient(userId) {
  try {
    return await integrationTokenService.getConnectedClient(userId);
  } catch (err) {
    if (err.statusCode === 400) return null; // "Gmail is not connected" - fall back to manual recording
    throw err;
  }
}

/** Finds the most recent Gmail thread already associated with this application, to keep a conversation together. */
async function findExistingThread(userId, applicationId) {
  return EmailLog.findOne({ userId, applicationId, gmailThreadId: { $ne: '' } }).sort({ createdAt: -1 }).lean();
}

/**
 * Sends (or, if Gmail isn't connected, manually records) one email for an
 * application. This is the single place that decides sent/failed status,
 * so every caller (plain compose, follow-up send) behaves identically and
 * a failed Gmail API call is never reported as sent (PRD Phase 1 §5.8,
 * Phase 2 §12.15).
 */
async function sendOrRecordEmail({ userId, application, emailLogId, recruiterId, to, cc, subject, body, emailType, force, attachments }) {
  if (!to || !to.trim()) {
    throw ApiError.badRequest('Cannot send/record an email without a recipient address.');
  }

  if (emailType === 'application' && !force) {
    const existingSent = await EmailLog.findOne({ userId, applicationId: application._id, emailType: 'application', status: 'sent' });
    if (existingSent) {
      throw ApiError.conflict('An application email was already recorded as sent for this application.', { existing: existingSent });
    }
  }

  const connected = await tryGetConnectedClient(userId);

  // A manual "record it as sent" fallback makes sense for a plain email the
  // user composed and sent themselves elsewhere - it never made sense for an
  // attachment, since there is no actual file transfer to vouch for. Rather
  // than silently claim a resume was emailed when it was not, this is a hard
  // requirement, not a soft fallback.
  if (attachments?.length && !connected) {
    throw ApiError.badRequest('Connect Gmail (Settings - Integrations) before sending an email with an attachment.');
  }

  let sendResult = null;
  let sendError = null;

  if (connected) {
    const priorThread = await findExistingThread(userId, application._id);
    let finalSubject = subject;
    if (priorThread?.gmailThreadId && !/^re:/i.test(subject || '')) {
      finalSubject = `Re: ${subject || priorThread.subject}`;
    }
    try {
      sendResult = await gmailService.sendEmail(connected.oauth2Client, {
        to,
        cc,
        subject: finalSubject,
        body,
        threadId: priorThread?.gmailThreadId || undefined,
        attachments,
      });
      subject = finalSubject;
    } catch (err) {
      sendError = err.message || 'Gmail send failed';
    }
  }

  const baseFields = {
    userId,
    applicationId: application._id,
    recruiterId: recruiterId || null,
    direction: 'sent',
    from: connected?.account?.accountEmail || '',
    to,
    cc: cc || [],
    subject,
    body,
    emailType,
    source: connected ? 'gmail_send' : 'manual',
  };

  let statusFields;
  if (connected && sendResult) {
    statusFields = { status: 'sent', sentAt: new Date(), gmailMessageId: sendResult.messageId, gmailThreadId: sendResult.threadId, failureReason: '' };
  } else if (connected && sendError) {
    statusFields = { status: 'failed', failureReason: sendError };
  } else {
    // Gmail not connected - Phase 1 manual-record behavior, unchanged.
    statusFields = { status: 'sent', sentAt: new Date() };
  }

  let emailLog;
  if (emailLogId) {
    emailLog = await EmailLog.findOne({ _id: emailLogId, userId, applicationId: application._id });
    if (!emailLog) throw ApiError.notFound('Draft not found');
    Object.assign(emailLog, baseFields, statusFields);
    await emailLog.save();
  } else {
    emailLog = await EmailLog.create({ ...baseFields, ...statusFields });
  }

  await logActivity({
    userId,
    entityType: 'application',
    entityId: application._id,
    action: statusFields.status === 'sent' ? 'email_sent' : 'email_send_failed',
    newValue: { emailLogId: emailLog._id, subject: emailLog.subject, status: statusFields.status },
  });

  return emailLog;
}

module.exports = { sendOrRecordEmail, tryGetConnectedClient, findExistingThread };
