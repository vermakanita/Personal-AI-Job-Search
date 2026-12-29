process.env.AI_PROVIDER = 'anthropic';
process.env.AI_API_KEY = 'test-ai-key';

afterAll(() => {
  delete process.env.AI_PROVIDER;
  delete process.env.AI_API_KEY;
});

// Proves quickApplyController's /social-drafts wiring (profile gate, request shape) - the real
// drafting prompt/parsing is covered by socialMessageDraftService.test.js.
jest.mock('../src/services/socialMessageDraftService', () => ({
  draftSocialMessages: jest.fn(),
}));

const { newAgent, registerAndLogin } = require('./helpers');
const socialMessageDraftService = require('../src/services/socialMessageDraftService');
const Resume = require('../src/models/Resume');
const Profile = require('../src/models/Profile');

async function createPrimaryResume(userId, profileId, extractedText) {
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

describe('POST /api/quick-apply/social-drafts', () => {
  let agent;

  beforeEach(async () => {
    agent = newAgent();
    await registerAndLogin(agent);
    jest.clearAllMocks();
  });

  it('400s only when jobDescription (the one thing you cannot draft from) is missing', async () => {
    const res = await agent.post('/api/quick-apply/social-drafts').send({ jobTitle: 'Dev' });

    expect(res.status).toBe(400);
    expect(socialMessageDraftService.draftSocialMessages).not.toHaveBeenCalled();
  });

  it('does not require jobTitle/companyName - a real post often names neither', async () => {
    socialMessageDraftService.draftSocialMessages.mockResolvedValue({
      linkedinMessage: 'Hi, interested in the freelance developer role...',
      whatsappMessage: 'Hi, applying for the freelance developer role...',
      missingInfo: [],
    });

    const res = await agent.post('/api/quick-apply/social-drafts').send({ jobDescription: 'Looking for a freelance developer.' });

    expect(res.status).toBe(200);
    expect(socialMessageDraftService.draftSocialMessages).toHaveBeenCalledWith(expect.objectContaining({ jobTitle: '', companyName: '' }));
  });

  it('drafts both messages, passing the real profile through to the service', async () => {
    socialMessageDraftService.draftSocialMessages.mockResolvedValue({
      linkedinMessage: 'Hi, interested in the Backend Developer role...',
      whatsappMessage: 'Hi, applying for Backend Developer...',
      missingInfo: [],
    });

    const res = await agent
      .post('/api/quick-apply/social-drafts')
      .send({ jobTitle: 'Backend Developer', companyName: 'Acme', jobDescription: 'Build APIs.' });

    expect(res.status).toBe(200);
    expect(res.body.data.linkedinMessage).toMatch(/Backend Developer/);
    expect(res.body.data.whatsappMessage).toMatch(/Backend Developer/);
    expect(socialMessageDraftService.draftSocialMessages).toHaveBeenCalledWith(
      expect.objectContaining({
        profile: expect.objectContaining({ name: 'Kanita Verma' }),
        jobTitle: 'Backend Developer',
        companyName: 'Acme',
        jobDescription: 'Build APIs.',
        resumeText: '',
      })
    );
  });

  it('passes the real primary resume text through for project/skill grounding when one is on file', async () => {
    const profile = await Profile.findOne().sort({ createdAt: -1 });
    await createPrimaryResume(profile.userId, profile._id, 'Built a real-time chat app using Node.js and Socket.io.');
    socialMessageDraftService.draftSocialMessages.mockResolvedValue({ linkedinMessage: 'msg', whatsappMessage: 'msg', missingInfo: [] });

    await agent.post('/api/quick-apply/social-drafts').send({ jobTitle: 'Backend Developer', companyName: 'Acme', jobDescription: 'Build APIs.' });

    expect(socialMessageDraftService.draftSocialMessages).toHaveBeenCalledWith(
      expect.objectContaining({ resumeText: 'Built a real-time chat app using Node.js and Socket.io.' })
    );
  });
});
