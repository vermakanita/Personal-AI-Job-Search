process.env.TOKEN_ENCRYPTION_KEY = 'e'.repeat(64);
process.env.GOOGLE_CLIENT_ID = 'test-client-id.apps.googleusercontent.com';
process.env.GOOGLE_CLIENT_SECRET = 'test-client-secret';
process.env.GOOGLE_REDIRECT_URI = 'http://localhost:5000/api/integrations/gmail/callback';
process.env.AI_PROVIDER = 'anthropic';
process.env.AI_API_KEY = 'test-ai-key';

afterAll(() => {
  delete process.env.GOOGLE_CLIENT_ID;
  delete process.env.GOOGLE_CLIENT_SECRET;
  delete process.env.GOOGLE_REDIRECT_URI;
  delete process.env.TOKEN_ENCRYPTION_KEY;
  delete process.env.AI_PROVIDER;
  delete process.env.AI_API_KEY;
});

// resumeTailorService, resumePdfGenerator (pdfkit can't load in Jest - see
// resumeTextExtractor.test.js) and aiEmailDraftService are mocked at the
// module boundary, same as jobDiscovery.test.js does for the equivalent
// auto-apply flow - this test is about quickApplyController's own
// orchestration (gates, record creation, status transitions), not about
// re-proving the AI/PDF libraries themselves.
jest.mock('../src/services/resumeTailorService', () => ({
  tailorResume: jest.fn(),
}));
jest.mock('../src/utils/resumePdfGenerator', () => ({
  generateResumePdf: jest.fn(),
}));
jest.mock('../src/services/aiEmailDraftService', () => ({
  ...jest.requireActual('../src/services/aiEmailDraftService'),
  draftEmail: jest.fn(),
}));
jest.mock('../src/services/gmailService', () => ({
  ...jest.requireActual('../src/services/gmailService'),
  sendEmail: jest.fn(),
}));

const { newAgent, registerAndLogin } = require('./helpers');
const resumeTailorService = require('../src/services/resumeTailorService');
const resumePdfGenerator = require('../src/utils/resumePdfGenerator');
const aiEmailDraftService = require('../src/services/aiEmailDraftService');
const gmailService = require('../src/services/gmailService');
const Resume = require('../src/models/Resume');
const Profile = require('../src/models/Profile');
const Application = require('../src/models/Application');
const Job = require('../src/models/Job');
const IntegrationAccount = require('../src/models/IntegrationAccount');
const { encrypt } = require('../src/utils/encryption');

const TAILORED = {
  name: 'Kanita Verma',
  contact: 'kanita@example.com',
  summary: 'Backend developer tailored for this role.',
  skills: ['Node.js', 'MongoDB'],
  experience: [{ title: 'Backend Developer', company: 'PrevCo', duration: '2022-2024', bullets: ['Built APIs.'] }],
  education: [],
};

async function connectFakeGmail(userId) {
  const encryptedTokenReference = encrypt(JSON.stringify({ accessToken: 'fake-access', refreshToken: 'fake-refresh', expiryDate: Date.now() + 3600000 }));
  await IntegrationAccount.create({ userId, provider: 'gmail', accountEmail: 'kanita@gmail.com', encryptedTokenReference, scopes: ['gmail.send', 'gmail.readonly'], connectionStatus: 'connected' });
}

async function createPrimaryResume(userId, profileId, extractedText = 'Real resume text: Node.js, MongoDB, 3 years experience.') {
  return Resume.create({
    userId,
    profileId,
    name: 'My Resume',
    secureFileReference: 'resumes/fake.pdf',
    originalFileName: 'fake.pdf',
    fileType: 'application/pdf',
    fileSizeBytes: 1234,
    extractedText,
    isPrimary: true,
  });
}

const QUICK_APPLY_PAYLOAD = {
  jobTitle: 'Senior Backend Developer',
  companyName: 'QuickApplyCo',
  jobDescription: 'We need a backend developer with Node.js and MongoDB experience.',
  hrEmail: 'hr@quickapplyco.com',
};

describe('Quick Apply - paste a job + HR email, AI tailors the resume and sends', () => {
  let agent;
  let userId;
  let profileId;

  beforeEach(async () => {
    jest.clearAllMocks();
    agent = newAgent();
    await registerAndLogin(agent);
    const profile = await Profile.findOne().sort({ createdAt: -1 });
    userId = profile.userId;
    profileId = profile._id;

    resumeTailorService.tailorResume.mockResolvedValue(TAILORED);
    resumePdfGenerator.generateResumePdf.mockResolvedValue(Buffer.from('%PDF-1.4 fake tailored resume'));
    aiEmailDraftService.draftEmail.mockResolvedValue({ subject: 'Application for Senior Backend Developer', body: 'Dear Hiring Manager, ...', missingInfo: [], aiGenerated: true });
  });

  it('requires a resume to be uploaded first', async () => {
    const res = await agent.post('/api/quick-apply').send(QUICK_APPLY_PAYLOAD);
    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/upload a resume/i);
  });

  it('requires the resume to actually have extracted text', async () => {
    await createPrimaryResume(userId, profileId, '');
    const res = await agent.post('/api/quick-apply').send(QUICK_APPLY_PAYLOAD);
    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/no extracted text/i);
  });

  it('requires Gmail to be connected (an attachment email can never be manually "recorded")', async () => {
    await createPrimaryResume(userId, profileId);
    const res = await agent.post('/api/quick-apply').send(QUICK_APPLY_PAYLOAD);
    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/connect gmail/i);
  });

  it('tailors the resume, drafts the email, sends it through Gmail, and marks everything applied', async () => {
    await connectFakeGmail(userId);
    gmailService.sendEmail.mockResolvedValue({ messageId: 'qa-msg-1', threadId: 'qa-thread-1' });
    await createPrimaryResume(userId, profileId);

    const res = await agent.post('/api/quick-apply').send(QUICK_APPLY_PAYLOAD);

    expect(res.status).toBe(201);
    expect(resumeTailorService.tailorResume).toHaveBeenCalledWith(
      expect.objectContaining({ resumeText: expect.stringContaining('Node.js'), jobTitle: 'Senior Backend Developer', companyName: 'QuickApplyCo' })
    );
    expect(aiEmailDraftService.draftEmail).toHaveBeenCalledTimes(1);
    expect(gmailService.sendEmail).toHaveBeenCalledTimes(1);
    const sendArgs = gmailService.sendEmail.mock.calls[0][1];
    expect(sendArgs.attachments).toHaveLength(1);
    expect(sendArgs.attachments[0].content).toBeInstanceOf(Buffer);

    expect(res.body.data.application.status).toBe('Applied');
    expect(res.body.data.emailLog.status).toBe('sent');
    expect(res.body.data.tailoredResume.isPrimary).toBe(false);
    expect(res.body.data.tailoredResume.name).toContain('QuickApplyCo');
    expect(res.body.data.recruiter.email).toBe('hr@quickapplyco.com');

    const job = await Job.findById(res.body.data.job._id);
    expect(job.jobState).toBe('applied');
    expect(job.discoveredBy).toBe('manual');

    const application = await Application.findById(res.body.data.application._id);
    expect(application.source).toBe('quick_apply');
    expect(application.resumeId.toString()).toBe(res.body.data.tailoredResume._id);
  });

  it('falls back to "Unknown role"/"Unknown company" instead of blocking when the post names neither', async () => {
    await connectFakeGmail(userId);
    gmailService.sendEmail.mockResolvedValue({ messageId: 'qa-msg-unknown', threadId: 'qa-thread-unknown' });
    await createPrimaryResume(userId, profileId);

    const res = await agent.post('/api/quick-apply').send({
      jobDescription: 'Looking for a freelance developer, HTML/CSS/JS, bug fixing and website development.',
      hrEmail: 'freelancer-contact@example.com',
    });

    expect(res.status).toBe(201);
    expect(res.body.data.job.title).toBe('Unknown role');
    expect(res.body.data.company.name).toBe('Unknown company');
    expect(res.body.data.application.status).toBe('Applied');
  });

  it('refuses a duplicate active application unless force is set', async () => {
    await connectFakeGmail(userId);
    // Two real sends happen here (the first attempt, then the forced retry)
    // - Gmail never returns the same message ID twice, so neither should this mock.
    gmailService.sendEmail.mockResolvedValueOnce({ messageId: 'qa-msg-2a', threadId: 'qa-thread-2a' }).mockResolvedValueOnce({ messageId: 'qa-msg-2b', threadId: 'qa-thread-2b' });
    await createPrimaryResume(userId, profileId);

    const first = await agent.post('/api/quick-apply').send(QUICK_APPLY_PAYLOAD);
    expect(first.status).toBe(201);

    const second = await agent.post('/api/quick-apply').send(QUICK_APPLY_PAYLOAD);
    expect(second.status).toBe(409);

    const third = await agent.post('/api/quick-apply').send({ ...QUICK_APPLY_PAYLOAD, force: true });
    expect(third.status).toBe(201);
  });

  it('never marks the application Applied if the Gmail send itself fails', async () => {
    await connectFakeGmail(userId);
    gmailService.sendEmail.mockRejectedValue(new Error('Gmail quota exceeded'));
    await createPrimaryResume(userId, profileId);

    const res = await agent.post('/api/quick-apply').send(QUICK_APPLY_PAYLOAD);

    expect(res.status).toBe(201); // the record-keeping call succeeds even though the send failed
    expect(res.body.data.emailLog.status).toBe('failed');
    expect(res.body.data.application.status).not.toBe('Applied');
  });
});
