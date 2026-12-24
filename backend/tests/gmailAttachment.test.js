process.env.TOKEN_ENCRYPTION_KEY = 'd'.repeat(64);
process.env.GOOGLE_CLIENT_ID = 'test-client-id.apps.googleusercontent.com';
process.env.GOOGLE_CLIENT_SECRET = 'test-client-secret';
process.env.GOOGLE_REDIRECT_URI = 'http://localhost:5000/api/integrations/gmail/callback';

afterAll(() => {
  delete process.env.GOOGLE_CLIENT_ID;
  delete process.env.GOOGLE_CLIENT_SECRET;
  delete process.env.GOOGLE_REDIRECT_URI;
  delete process.env.TOKEN_ENCRYPTION_KEY;
});

jest.mock('../src/services/gmailService', () => ({
  ...jest.requireActual('../src/services/gmailService'),
  sendEmail: jest.fn(),
}));

const gmailService = require('../src/services/gmailService');
const emailSendService = require('../src/services/emailSendService');
const { newAgent, registerAndLogin } = require('./helpers');
const IntegrationAccount = require('../src/models/IntegrationAccount');
const Application = require('../src/models/Application');
const Profile = require('../src/models/Profile');
const { encrypt } = require('../src/utils/encryption');

function decodeRaw(raw) {
  const base64 = raw.replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(base64, 'base64').toString('utf8');
}

async function connectFakeGmail(userId) {
  const encryptedTokenReference = encrypt(JSON.stringify({ accessToken: 'fake-access', refreshToken: 'fake-refresh', expiryDate: Date.now() + 3600000 }));
  await IntegrationAccount.create({ userId, provider: 'gmail', accountEmail: 'kanita@gmail.com', encryptedTokenReference, scopes: ['gmail.send', 'gmail.readonly'], connectionStatus: 'connected' });
}

describe('gmailService.buildRawMessage - attachments', () => {
  it('builds a plain text/plain message when there are no attachments (unchanged behavior)', () => {
    const raw = gmailService.buildRawMessage({ to: 'hr@co.com', subject: 'Hi', body: 'Hello there' });
    const decoded = decodeRaw(raw);
    expect(decoded).toContain('Content-Type: text/plain; charset="UTF-8"');
    expect(decoded).not.toContain('multipart/mixed');
    expect(decoded).toContain('Hello there');
  });

  it('builds a multipart/mixed message with a base64-encoded attachment', () => {
    const fileContent = Buffer.from('%PDF-1.4 real-looking resume bytes');
    const raw = gmailService.buildRawMessage({
      to: 'hr@co.com',
      subject: 'Application',
      body: 'Please find my resume attached.',
      attachments: [{ filename: 'My_Resume.pdf', mimeType: 'application/pdf', content: fileContent }],
    });
    const decoded = decodeRaw(raw);

    expect(decoded).toContain('Content-Type: multipart/mixed; boundary="');
    expect(decoded).toContain('Content-Type: application/pdf; name="My_Resume.pdf"');
    expect(decoded).toContain('Content-Disposition: attachment; filename="My_Resume.pdf"');
    expect(decoded).toContain('Content-Transfer-Encoding: base64');
    expect(decoded).toContain('Please find my resume attached.');

    // The attachment's own base64 content must actually be the real file bytes, not a placeholder.
    const expectedBase64 = fileContent.toString('base64');
    expect(decoded.replace(/\r\n/g, '')).toContain(expectedBase64);
  });

  it('supports multiple attachments in one message', () => {
    const raw = gmailService.buildRawMessage({
      to: 'hr@co.com',
      subject: 'Application',
      body: 'Two files attached.',
      attachments: [
        { filename: 'resume.pdf', mimeType: 'application/pdf', content: Buffer.from('resume-bytes') },
        { filename: 'cover.pdf', mimeType: 'application/pdf', content: Buffer.from('cover-bytes') },
      ],
    });
    const decoded = decodeRaw(raw);
    expect(decoded).toContain('filename="resume.pdf"');
    expect(decoded).toContain('filename="cover.pdf"');
  });
});

describe('emailSendService - attachments require a real Gmail send, never a fabricated "sent" record', () => {
  let agent;
  let userId;

  beforeEach(async () => {
    jest.clearAllMocks();
    agent = newAgent();
    await registerAndLogin(agent);
    const profile = await Profile.findOne().sort({ createdAt: -1 });
    userId = profile.userId;
  });

  async function createRealApplication(suffix) {
    const job = (await agent.post('/api/jobs').send({ companyName: `AttachCo ${suffix}`, title: 'Backend Developer', jobUrl: `https://attachco.com/careers/${suffix}` })).body.data;
    const appRes = (await agent.post('/api/applications').send({ jobId: job._id })).body.data;
    return Application.findById(appRes._id);
  }

  it('refuses to "record" an attachment email manually when Gmail is not connected - there is nothing real to vouch for', async () => {
    const application = await createRealApplication('a');

    await expect(
      emailSendService.sendOrRecordEmail({
        userId,
        application,
        to: 'hr@attachco.com',
        subject: 'Application',
        body: 'See attached resume.',
        emailType: 'application',
        attachments: [{ filename: 'resume.pdf', mimeType: 'application/pdf', content: Buffer.from('fake pdf bytes') }],
      })
    ).rejects.toThrow(/connect gmail/i);

    expect(gmailService.sendEmail).not.toHaveBeenCalled();
  });

  it('actually sends the attachment through Gmail when connected, and records it as sent', async () => {
    await connectFakeGmail(userId);
    gmailService.sendEmail.mockResolvedValue({ messageId: 'msg-attach-1', threadId: 'thread-attach-1' });
    const application = await createRealApplication('b');
    const fileContent = Buffer.from('%PDF-1.4 real tailored resume bytes');

    const emailLog = await emailSendService.sendOrRecordEmail({
      userId,
      application,
      to: 'hr@attachco.com',
      subject: 'Application',
      body: 'See attached resume.',
      emailType: 'application',
      attachments: [{ filename: 'resume.pdf', mimeType: 'application/pdf', content: fileContent }],
    });

    expect(emailLog.status).toBe('sent');
    expect(emailLog.gmailMessageId).toBe('msg-attach-1');
    expect(gmailService.sendEmail).toHaveBeenCalledTimes(1);
    const callArgs = gmailService.sendEmail.mock.calls[0][1];
    expect(callArgs.attachments).toEqual([{ filename: 'resume.pdf', mimeType: 'application/pdf', content: fileContent }]);
  });
});
