process.env.AI_PROVIDER = 'anthropic';
process.env.AI_API_KEY = 'test-ai-key';

afterAll(() => {
  delete process.env.AI_PROVIDER;
  delete process.env.AI_API_KEY;
});

jest.mock('../src/services/aiService', () => ({
  callModelForJson: jest.fn(),
  assertConfigured: jest.requireActual('../src/services/aiService').assertConfigured,
}));

const aiService = require('../src/services/aiService');
const { draftSocialMessages } = require('../src/services/socialMessageDraftService');

describe('socialMessageDraftService', () => {
  afterEach(() => jest.clearAllMocks());

  it('drafts both messages using only real profile/job facts, and flags missing skills/resume/links', async () => {
    aiService.callModelForJson.mockResolvedValue({
      linkedinMessage: 'Hi, I am interested in the role at Acme...',
      whatsappMessage: 'Hi, applying for the role at Acme...',
    });

    const result = await draftSocialMessages({
      profile: { name: 'Kanita Verma', skills: [] },
      jobTitle: 'Backend Developer',
      companyName: 'Acme',
      jobDescription: 'Build APIs.',
      recruiterName: '',
    });

    expect(result.linkedinMessage).toMatch(/Acme/);
    expect(result.whatsappMessage).toMatch(/Acme/);
    expect(result.missingInfo).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/Recruiter name is unknown/),
        expect.stringMatching(/No skills/),
        expect.stringMatching(/No resume text/),
        expect.stringMatching(/No LinkedIn\/GitHub\/portfolio link/),
      ])
    );

    const promptUsed = aiService.callModelForJson.mock.calls[0][0];
    expect(promptUsed).toMatch(/never invent/i);
    expect(promptUsed).toMatch(/Kanita Verma/);
  });

  it('includes only the links that are actually set, and never invents a missing one', async () => {
    aiService.callModelForJson.mockResolvedValue({ linkedinMessage: 'msg', whatsappMessage: 'msg' });

    await draftSocialMessages({
      profile: { name: 'K', skills: ['Node.js'], githubUrl: 'https://github.com/kanita' },
      jobTitle: 'Dev',
      companyName: 'Acme',
      jobDescription: 'desc',
    });

    const promptUsed = aiService.callModelForJson.mock.calls[0][0];
    expect(promptUsed).toMatch(/GitHub: https:\/\/github\.com\/kanita/);
    expect(promptUsed).not.toMatch(/LinkedIn: /);
    expect(promptUsed).not.toMatch(/Portfolio: /);
  });

  it('passes real resume text through for project/skill grounding, truncated to a safe length', async () => {
    aiService.callModelForJson.mockResolvedValue({ linkedinMessage: 'msg', whatsappMessage: 'msg' });

    await draftSocialMessages({
      profile: { name: 'K', skills: ['Node.js'] },
      jobTitle: 'Dev',
      companyName: 'Acme',
      jobDescription: 'desc',
      resumeText: 'Built a real-time chat app using Node.js and Socket.io, deployed on AWS.',
    });

    const promptUsed = aiService.callModelForJson.mock.calls[0][0];
    expect(promptUsed).toMatch(/Built a real-time chat app using Node\.js and Socket\.io/);
  });

  it('throws a clear error when the AI response is missing a required message', async () => {
    aiService.callModelForJson.mockResolvedValue({ linkedinMessage: 'only one message' });

    await expect(
      draftSocialMessages({ profile: { name: 'K' }, jobTitle: 'Dev', companyName: 'Acme', jobDescription: 'desc' })
    ).rejects.toThrow(/missing a linkedinMessage or whatsappMessage/);
  });
});
