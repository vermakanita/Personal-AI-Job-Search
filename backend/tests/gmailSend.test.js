process.env.TOKEN_ENCRYPTION_KEY = 'c'.repeat(64);
process.env.GOOGLE_CLIENT_ID = 'test-client-id.apps.googleusercontent.com';
process.env.GOOGLE_CLIENT_SECRET = 'test-client-secret';
process.env.GOOGLE_REDIRECT_URI = 'http://localhost:5000/api/integrations/gmail/callback';

// With --runInBand all test files share one Node process, so process.env
// changes here would otherwise leak into whichever file runs next (Jest
// resets the module/require cache per file, but never process.env itself).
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

const { newAgent, registerAndLogin } = require('./helpers');
const gmailService = require('../src/services/gmailService');
const IntegrationAccount = require('../src/models/IntegrationAccount');
const Profile = require('../src/models/Profile');
const { encrypt } = require('../src/utils/encryption');

async function connectFakeGmail(userId, accountEmail = 'kanita@gmail.com') {
  const encryptedTokenReference = encrypt(JSON.stringify({ accessToken: 'fake-access', refreshToken: 'fake-refresh', expiryDate: Date.now() + 3600000 }));
  await IntegrationAccount.create({ userId, provider: 'gmail', accountEmail, encryptedTokenReference, scopes: ['gmail.send', 'gmail.readonly'], connectionStatus: 'connected' });
}

async function createApplication(agent, suffix) {
  const job = (await agent.post('/api/jobs').send({ companyName: `GmailSendCo ${suffix}`, title: 'Backend Developer', jobUrl: `https://gmailsendco.com/careers/${suffix}` })).body.data;
  return (await agent.post('/api/applications').send({ jobId: job._id })).body.data;
}

describe('Sending email through a connected Gmail account', () => {
  let agent;
  let userId;

  beforeEach(async () => {
    jest.clearAllMocks();
    agent = newAgent();
    await registerAndLogin(agent);
    const profile = await Profile.findOne().sort({ createdAt: -1 });
    userId = profile.userId;
  });

  it('actually sends via Gmail and stores the returned message/thread IDs', async () => {
    await connectFakeGmail(userId);
    gmailService.sendEmail.mockResolvedValue({ messageId: 'msg-1', threadId: 'thread-1' });

    const app = await createApplication(agent, 'a');
    const res = await agent.post('/api/emails/send').send({ applicationId: app._id, to: 'hr@gmailsendco.com', subject: 'Application', emailType: 'application' });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('sent');
    expect(res.body.data.gmailMessageId).toBe('msg-1');
    expect(res.body.data.gmailThreadId).toBe('thread-1');
    expect(res.body.data.source).toBe('gmail_send');
    expect(gmailService.sendEmail).toHaveBeenCalledTimes(1);
  });

  it('records a failed status (never "sent") when the Gmail API call itself fails', async () => {
    await connectFakeGmail(userId);
    gmailService.sendEmail.mockRejectedValue(new Error('Gmail API rate limit exceeded'));

    const app = await createApplication(agent, 'b');
    const res = await agent.post('/api/emails/send').send({ applicationId: app._id, to: 'hr@gmailsendco.com', subject: 'Application', emailType: 'application' });

    expect(res.status).toBe(200); // the record-keeping call itself succeeds
    expect(res.body.data.status).toBe('failed');
    expect(res.body.data.status).not.toBe('sent');
    expect(res.body.data.failureReason).toMatch(/rate limit/i);
  });

  it('falls back to manual recording (Phase 1 behavior) when Gmail is not connected', async () => {
    const app = await createApplication(agent, 'c');
    const res = await agent.post('/api/emails/send').send({ applicationId: app._id, to: 'hr@gmailsendco.com', subject: 'Application', emailType: 'application' });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('sent');
    expect(res.body.data.source).toBe('manual');
    expect(res.body.data.gmailMessageId).toBe('');
    expect(gmailService.sendEmail).not.toHaveBeenCalled();
  });

  it('blocks the third follow-up attempt before ever calling the Gmail API', async () => {
    await connectFakeGmail(userId);
    // Distinct IDs per call - Gmail never returns the same message ID twice,
    // and EmailLog enforces that uniqueness for real (see encryption/dup
    // prevention tests), so the mock must reflect that too.
    gmailService.sendEmail.mockResolvedValueOnce({ messageId: 'm1', threadId: 't' }).mockResolvedValueOnce({ messageId: 'm2', threadId: 't' });

    const app = await createApplication(agent, 'e');
    await agent.post(`/api/applications/${app._id}/follow-ups/send-email`).send({ to: 'hr@gmailsendco.com', subject: 'Checking in', body: 'Hi' });
    await agent.post(`/api/applications/${app._id}/follow-ups/send-email`).send({ to: 'hr@gmailsendco.com', subject: 'Checking in again', body: 'Hi' });

    gmailService.sendEmail.mockClear();
    const third = await agent.post(`/api/applications/${app._id}/follow-ups/send-email`).send({ to: 'hr@gmailsendco.com', subject: 'One more time', body: 'Hi' });

    expect(third.status).toBe(409);
    expect(gmailService.sendEmail).not.toHaveBeenCalled(); // cap checked before attempting to send

    const check = await agent.get(`/api/applications/${app._id}`);
    expect(check.body.data.application.followUpCount).toBe(2);
  });

  it('counts a failed follow-up send against the cap without ever marking it sent', async () => {
    await connectFakeGmail(userId);
    gmailService.sendEmail.mockRejectedValue(new Error('SMTP rejected'));

    const app = await createApplication(agent, 'f');
    const res = await agent.post(`/api/applications/${app._id}/follow-ups/send-email`).send({ to: 'hr@gmailsendco.com', subject: 'Checking in', body: 'Hi' });

    expect(res.status).toBe(200);
    expect(res.body.data.emailLog.status).toBe('failed');
    expect(res.body.data.application.followUpCount).toBe(1);
    expect(res.body.data.application.followUpHistory[0].status).toBe('failed');
  });

  it('continues an existing Gmail thread for a second email on the same application', async () => {
    await connectFakeGmail(userId);
    gmailService.sendEmail.mockResolvedValueOnce({ messageId: 'msg-1', threadId: 'thread-1' }).mockResolvedValueOnce({ messageId: 'msg-2', threadId: 'thread-1' });

    const app = await createApplication(agent, 'd');
    await agent.post('/api/emails/send').send({ applicationId: app._id, to: 'hr@gmailsendco.com', subject: 'Application', emailType: 'application' });
    await agent.post('/api/emails/send').send({ applicationId: app._id, to: 'hr@gmailsendco.com', subject: 'Checking in', emailType: 'follow_up_1' });

    const secondCallArgs = gmailService.sendEmail.mock.calls[1][1];
    expect(secondCallArgs.threadId).toBe('thread-1');
  });
});
