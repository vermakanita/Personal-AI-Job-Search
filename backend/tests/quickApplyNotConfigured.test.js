const { newAgent, registerAndLogin } = require('./helpers');
const Resume = require('../src/models/Resume');
const Profile = require('../src/models/Profile');

describe('Quick Apply - honest "not configured" behavior', () => {
  let agent;

  beforeEach(async () => {
    agent = newAgent();
    await registerAndLogin(agent);
  });

  it('responds 501 (never a fabricated send) when AI is not configured, even with a real resume on file', async () => {
    const profile = await Profile.findOne().sort({ createdAt: -1 });
    await Resume.create({
      userId: profile.userId,
      profileId: profile._id,
      name: 'My Resume',
      secureFileReference: 'resumes/fake.pdf',
      originalFileName: 'fake.pdf',
      fileType: 'application/pdf',
      fileSizeBytes: 1234,
      extractedText: 'Real resume text: Node.js, MongoDB, 3 years experience.',
      isPrimary: true,
    });

    const res = await agent.post('/api/quick-apply').send({
      jobTitle: 'Senior Backend Developer',
      companyName: 'QuickApplyCo',
      jobDescription: 'We need a backend developer.',
      hrEmail: 'hr@quickapplyco.com',
    });

    expect(res.status).toBe(501);
    expect(res.body.error.message).toMatch(/AI_PROVIDER|AI_API_KEY/);
  });

  it('responds 501 from /extract too (never guesses at a job post without AI)', async () => {
    const res = await agent.post('/api/quick-apply/extract').send({ postText: 'We are hiring a Backend Developer, email hr@co.com' });

    expect(res.status).toBe(501);
    expect(res.body.error.message).toMatch(/AI_PROVIDER|AI_API_KEY/);
  });

  it('responds 501 from /social-drafts too (never fabricates an outreach message without AI)', async () => {
    const res = await agent
      .post('/api/quick-apply/social-drafts')
      .send({ jobTitle: 'Backend Developer', companyName: 'QuickApplyCo', jobDescription: 'We need a backend developer.' });

    expect(res.status).toBe(501);
    expect(res.body.error.message).toMatch(/AI_PROVIDER|AI_API_KEY/);
  });
});
