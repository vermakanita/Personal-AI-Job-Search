process.env.TOKEN_ENCRYPTION_KEY = 'd'.repeat(64);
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
  listMessageIds: jest.fn(),
  listThreadMessageIds: jest.fn().mockResolvedValue([]),
  getMessage: jest.fn(),
}));

const { newAgent, registerAndLogin } = require('./helpers');
const gmailService = require('../src/services/gmailService');
const IntegrationAccount = require('../src/models/IntegrationAccount');
const Profile = require('../src/models/Profile');
const EmailLog = require('../src/models/EmailLog');
const Application = require('../src/models/Application');
const { encrypt } = require('../src/utils/encryption');

async function connectFakeGmail(userId) {
  const encryptedTokenReference = encrypt(JSON.stringify({ accessToken: 'fake-access', refreshToken: 'fake-refresh', expiryDate: Date.now() + 3600000 }));
  await IntegrationAccount.create({ userId, provider: 'gmail', accountEmail: 'kanita@gmail.com', encryptedTokenReference, scopes: [], connectionStatus: 'connected' });
}

function fakeMessage({ id, threadId, from, to, subject, body, labelIds }) {
  return { id, threadId, labelIds, from, to, subject, body, internalDate: new Date(), messageIdHeader: `<${id}@mail.gmail.com>` };
}

describe('Gmail sync - matching, idempotency, unmatched handling', () => {
  let agent;
  let userId;

  beforeEach(async () => {
    jest.clearAllMocks();
    agent = newAgent();
    await registerAndLogin(agent);
    const profile = await Profile.findOne().sort({ createdAt: -1 });
    userId = profile.userId;
    await connectFakeGmail(userId);
  });

  it('matches a message to an application via a known recruiter address', async () => {
    const job = (await agent.post('/api/jobs').send({ companyName: 'SyncCo', title: 'Dev', jobUrl: 'https://syncco.com/dev' })).body.data;
    const app = (await agent.post('/api/applications').send({ jobId: job._id })).body.data;
    const recruiter = (await agent.post('/api/recruiters').send({ companyId: job.companyId, name: 'Priya Sharma', email: 'priya@syncco.com' })).body.data;
    await agent.put(`/api/applications/${app._id}`).send({ recruiterIds: [recruiter._id] });

    gmailService.listMessageIds.mockResolvedValue([{ id: 'm1', threadId: 't1' }]);
    gmailService.getMessage.mockResolvedValue(
      fakeMessage({ id: 'm1', threadId: 't1', from: 'Priya Sharma <priya@syncco.com>', to: 'kanita@gmail.com', subject: 'Re: your application', body: 'Thanks for applying!', labelIds: ['INBOX'] })
    );

    const res = await agent.post('/api/integrations/gmail/sync');
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ created: 1, matched: 1, unmatched: 0 });

    const emailLog = await EmailLog.findOne({ userId, gmailMessageId: 'm1' });
    expect(emailLog.matchStatus).toBe('matched');
    expect(String(emailLog.applicationId)).toBe(String(app._id));

    const reloadedApp = await Application.findById(app._id);
    expect(reloadedApp.followUpsPaused).toBe(true); // recruiter reply detected -> follow-ups paused
    expect(reloadedApp.status).toBe('Recruiter Replied');
  });

  it('places a message from an unknown sender in the unmatched list instead of guessing', async () => {
    const job = (await agent.post('/api/jobs').send({ companyName: 'SyncCo2', title: 'Dev', jobUrl: 'https://syncco2.com/dev' })).body.data;
    await agent.post('/api/applications').send({ jobId: job._id });
    const recruiter = (await agent.post('/api/recruiters').send({ companyId: job.companyId, name: 'Known Person', email: 'known@syncco2.com' })).body.data;
    void recruiter;

    gmailService.listMessageIds.mockResolvedValue([{ id: 'm2', threadId: 't2' }]);
    gmailService.getMessage.mockResolvedValue(
      fakeMessage({ id: 'm2', threadId: 't2', from: 'random-stranger@somewhere.com', to: 'kanita@gmail.com', subject: 'Newsletter', body: 'Unrelated content', labelIds: ['INBOX'] })
    );

    const res = await agent.post('/api/integrations/gmail/sync');
    expect(res.body.data).toMatchObject({ created: 1, matched: 0, unmatched: 1 });

    const unmatchedRes = await agent.get('/api/emails/unmatched');
    expect(unmatchedRes.body.data).toHaveLength(1);
    expect(unmatchedRes.body.data[0].gmailMessageId).toBe('m2');
  });

  it('lets an unmatched email be manually linked to an application', async () => {
    const job = (await agent.post('/api/jobs').send({ companyName: 'SyncCo3', title: 'Dev', jobUrl: 'https://syncco3.com/dev' })).body.data;
    const app = (await agent.post('/api/applications').send({ jobId: job._id })).body.data;

    gmailService.listMessageIds.mockResolvedValue([]);
    // No known recruiter yet, so nothing to search by - simulate an unmatched row directly via a prior "from unknown" sync.
    await EmailLog.create({ userId, applicationId: null, direction: 'received', from: 'someone@syncco3.com', to: 'kanita@gmail.com', subject: 'Hi', gmailMessageId: 'm3', matchStatus: 'unmatched', status: 'received' });

    const linkRes = await agent.post(`/api/emails/${(await EmailLog.findOne({ gmailMessageId: 'm3' }))._id}/link`).send({ applicationId: app._id });
    expect(linkRes.status).toBe(200);
    expect(linkRes.body.data.matchStatus).toBe('matched');
    expect(linkRes.body.data.applicationId).toBe(app._id);

    const unmatchedAfter = await agent.get('/api/emails/unmatched');
    expect(unmatchedAfter.body.data).toHaveLength(0);
  });

  it('is idempotent: running sync twice never creates a duplicate EmailLog for the same Gmail message', async () => {
    const job = (await agent.post('/api/jobs').send({ companyName: 'SyncCo4', title: 'Dev', jobUrl: 'https://syncco4.com/dev' })).body.data;
    const app = (await agent.post('/api/applications').send({ jobId: job._id })).body.data;
    const recruiter = (await agent.post('/api/recruiters').send({ companyId: job.companyId, name: 'R', email: 'r@syncco4.com' })).body.data;
    await agent.put(`/api/applications/${app._id}`).send({ recruiterIds: [recruiter._id] });

    gmailService.listMessageIds.mockResolvedValue([{ id: 'm4', threadId: 't4' }]);
    gmailService.getMessage.mockResolvedValue(
      fakeMessage({ id: 'm4', threadId: 't4', from: 'r@syncco4.com', to: 'kanita@gmail.com', subject: 'Reply', body: 'body', labelIds: ['INBOX'] })
    );

    await agent.post('/api/integrations/gmail/sync');
    const secondRun = await agent.post('/api/integrations/gmail/sync');

    expect(secondRun.body.data.skippedDuplicates).toBeGreaterThanOrEqual(1);
    const count = await EmailLog.countDocuments({ userId, gmailMessageId: 'm4' });
    expect(count).toBe(1);
  });

  it('stops follow-ups via the sync-detected reply path, blocking a subsequent follow-up attempt', async () => {
    const job = (await agent.post('/api/jobs').send({ companyName: 'SyncCo5', title: 'Dev', jobUrl: 'https://syncco5.com/dev' })).body.data;
    const app = (await agent.post('/api/applications').send({ jobId: job._id })).body.data;
    const recruiter = (await agent.post('/api/recruiters').send({ companyId: job.companyId, name: 'R5', email: 'r5@syncco5.com' })).body.data;
    await agent.put(`/api/applications/${app._id}`).send({ recruiterIds: [recruiter._id] });

    gmailService.listMessageIds.mockResolvedValue([{ id: 'm5', threadId: 't5' }]);
    gmailService.getMessage.mockResolvedValue(
      fakeMessage({ id: 'm5', threadId: 't5', from: 'r5@syncco5.com', to: 'kanita@gmail.com', subject: 'Reply', body: 'We will review', labelIds: ['INBOX'] })
    );
    await agent.post('/api/integrations/gmail/sync');

    const attempt = await agent.post(`/api/applications/${app._id}/follow-ups`).send({ outcome: 'sent' });
    expect(attempt.status).toBe(409);
  });

  // Regression test: Gmail's search `q` parameter has no `threadId:` operator
  // (a live-audit finding), so continuing a thread we already track must go
  // through gmailService.listThreadMessageIds (threads.get), not a search.
  it('finds a new message in an already-tracked thread via listThreadMessageIds, even from an address with no recruiter on file', async () => {
    const job = (await agent.post('/api/jobs').send({ companyName: 'SyncCo6', title: 'Dev', jobUrl: 'https://syncco6.com/dev' })).body.data;
    const app = (await agent.post('/api/applications').send({ jobId: job._id })).body.data;
    const recruiter = (await agent.post('/api/recruiters').send({ companyId: job.companyId, name: 'R6', email: 'r6@syncco6.com' })).body.data;
    await agent.put(`/api/applications/${app._id}`).send({ recruiterIds: [recruiter._id] });

    // First sync: discovers the first message via the recruiter-address search.
    gmailService.listMessageIds.mockResolvedValue([{ id: 'm6a', threadId: 't6' }]);
    gmailService.getMessage.mockResolvedValueOnce(
      fakeMessage({ id: 'm6a', threadId: 't6', from: 'r6@syncco6.com', to: 'kanita@gmail.com', subject: 'Re: your application', body: 'first message', labelIds: ['INBOX'] })
    );
    await agent.post('/api/integrations/gmail/sync');

    // Second sync: a reply arrives in the SAME thread from a different
    // address with no recruiter record at all - should still be found via
    // listThreadMessageIds (thread continuation), not the recruiter search.
    gmailService.listMessageIds.mockResolvedValue([]); // recruiter-address search finds nothing new
    gmailService.listThreadMessageIds.mockResolvedValueOnce([{ id: 'm6b', threadId: 't6' }]);
    gmailService.getMessage.mockResolvedValueOnce(
      fakeMessage({ id: 'm6b', threadId: 't6', from: 'someone-else@syncco6.com', to: 'kanita@gmail.com', subject: 'Re: your application', body: 'second message, different sender', labelIds: ['INBOX'] })
    );

    const res = await agent.post('/api/integrations/gmail/sync');
    expect(res.body.data).toMatchObject({ created: 1, matched: 1, unmatched: 0 });

    const emailLog = await EmailLog.findOne({ userId, gmailMessageId: 'm6b' });
    expect(emailLog.matchStatus).toBe('matched');
    expect(String(emailLog.applicationId)).toBe(String(app._id));
  });

  it("never searches on the connected account's own address, so sync cannot sweep in unrelated personal mail", async () => {
    const job = (await agent.post('/api/jobs').send({ companyName: 'SelfAddrCo', title: 'Dev', jobUrl: 'https://selfaddrco.com/dev' })).body.data;
    // A recruiter record accidentally sharing the connected account's own address.
    await agent.post('/api/recruiters').send({ companyId: job.companyId, name: 'Accidental self-entry', email: 'kanita@gmail.com' });

    gmailService.listMessageIds.mockResolvedValue([]);
    await agent.post('/api/integrations/gmail/sync');

    // The only recruiter on file shares the connected account's own address,
    // so the recruiter-address search must have been skipped entirely.
    expect(gmailService.listMessageIds).not.toHaveBeenCalled();
  });
});
