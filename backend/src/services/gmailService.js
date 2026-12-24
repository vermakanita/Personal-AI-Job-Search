const crypto = require('crypto');
const { google } = require('googleapis');

function getClient(oauth2Client) {
  return google.gmail({ version: 'v1', auth: oauth2Client });
}

function encodeBase64Url(buffer) {
  return buffer.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function buildRawMessage({ to, cc, subject, body, inReplyTo, attachments }) {
  const headers = [`To: ${to}`, cc?.length ? `Cc: ${cc.join(', ')}` : null, `Subject: ${subject || '(no subject)'}`, 'MIME-Version: 1.0'];
  if (inReplyTo) {
    headers.push(`In-Reply-To: ${inReplyTo}`, `References: ${inReplyTo}`);
  }

  if (!attachments?.length) {
    headers.push('Content-Type: text/plain; charset="UTF-8"');
    const message = `${headers.filter(Boolean).join('\r\n')}\r\n\r\n${body || ''}`;
    return encodeBase64Url(Buffer.from(message, 'utf8'));
  }

  // Attachments need a multipart/mixed body: one text part, one base64 part
  // per file, each separated by a boundary unlikely to appear in real content.
  const boundary = `b_${crypto.randomBytes(16).toString('hex')}`;
  headers.push(`Content-Type: multipart/mixed; boundary="${boundary}"`);

  const parts = [
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    '',
    body || '',
  ];
  for (const att of attachments) {
    const base64Content = att.content.toString('base64').replace(/(.{76})/g, '$1\r\n');
    parts.push(
      '',
      `--${boundary}`,
      `Content-Type: ${att.mimeType}; name="${att.filename}"`,
      'Content-Transfer-Encoding: base64',
      `Content-Disposition: attachment; filename="${att.filename}"`,
      '',
      base64Content
    );
  }
  parts.push('', `--${boundary}--`);

  const message = `${headers.filter(Boolean).join('\r\n')}\r\n\r\n${parts.join('\r\n')}`;
  return encodeBase64Url(Buffer.from(message, 'utf8'));
}

/**
 * Sends an email through the connected Gmail account. If threadId is given,
 * Gmail groups it into that conversation (best-effort - full RFC-correct
 * threading also needs the original message's RFC822 Message-ID, which
 * Gmail's API exposes as the 'Message-ID' header on the original message;
 * callers that have it should pass it as inReplyTo). attachments is an
 * optional array of { filename, mimeType, content: Buffer }.
 */
async function sendEmail(oauth2Client, { to, cc, subject, body, threadId, inReplyTo, attachments }) {
  const gmail = getClient(oauth2Client);
  const raw = buildRawMessage({ to, cc, subject, body, inReplyTo, attachments });
  const { data } = await gmail.users.messages.send({
    userId: 'me',
    requestBody: { raw, ...(threadId ? { threadId } : {}) },
  });
  return { messageId: data.id, threadId: data.threadId };
}

async function getProfileEmail(oauth2Client) {
  const gmail = getClient(oauth2Client);
  const { data } = await gmail.users.getProfile({ userId: 'me' });
  return data.emailAddress;
}

/** Returns [{ id, threadId }] for messages matching a Gmail search query. */
async function listMessageIds(oauth2Client, { query, maxResults = 50 }) {
  const gmail = getClient(oauth2Client);
  const results = [];
  let pageToken;
  do {
    const { data } = await gmail.users.messages.list({ userId: 'me', q: query, maxResults, pageToken });
    results.push(...(data.messages || []));
    pageToken = data.nextPageToken;
  } while (pageToken && results.length < maxResults);
  return results.slice(0, maxResults);
}

/**
 * Returns [{ id, threadId }] for every message in a known thread. Gmail's
 * search `q` parameter has no `threadId:` operator, so continuing a thread
 * we already track must go through threads.get, not messages.list.
 */
async function listThreadMessageIds(oauth2Client, threadId) {
  const gmail = getClient(oauth2Client);
  const { data } = await gmail.users.threads.get({ userId: 'me', id: threadId, format: 'minimal' });
  return (data.messages || []).map((m) => ({ id: m.id, threadId: data.id }));
}

function findHeader(headers, name) {
  const header = (headers || []).find((h) => h.name.toLowerCase() === name.toLowerCase());
  return header?.value || '';
}

function decodeBody(payload) {
  if (!payload) return '';
  if (payload.body?.data) {
    return Buffer.from(payload.body.data, 'base64').toString('utf8');
  }
  const textPart = (payload.parts || []).find((p) => p.mimeType === 'text/plain') || (payload.parts || []).find((p) => p.mimeType === 'text/html');
  if (textPart?.body?.data) {
    return Buffer.from(textPart.body.data, 'base64').toString('utf8');
  }
  // Fall back into nested multipart/alternative parts.
  for (const part of payload.parts || []) {
    const nested = decodeBody(part);
    if (nested) return nested;
  }
  return '';
}

/** Fetches and parses one message into the shape our sync service needs. */
async function getMessage(oauth2Client, id) {
  const gmail = getClient(oauth2Client);
  const { data } = await gmail.users.messages.get({ userId: 'me', id, format: 'full' });
  const headers = data.payload?.headers || [];
  return {
    id: data.id,
    threadId: data.threadId,
    labelIds: data.labelIds || [],
    internalDate: data.internalDate ? new Date(Number(data.internalDate)) : new Date(),
    from: findHeader(headers, 'From'),
    to: findHeader(headers, 'To'),
    subject: findHeader(headers, 'Subject'),
    messageIdHeader: findHeader(headers, 'Message-ID'),
    body: decodeBody(data.payload).slice(0, 20000), // cap stored body size
  };
}

module.exports = { sendEmail, getProfileEmail, listMessageIds, listThreadMessageIds, getMessage, buildRawMessage };
