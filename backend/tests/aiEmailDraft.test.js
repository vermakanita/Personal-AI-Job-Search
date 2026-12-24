const { newAgent, registerAndLogin } = require('./helpers');
const aiEmailDraftService = require('../src/services/aiEmailDraftService');

describe('AI email drafting', () => {
  let agent;

  beforeEach(async () => {
    agent = newAgent();
    await registerAndLogin(agent);
  });

  it('responds 501 (not fabricated) when no AI provider is configured', async () => {
    const job = (await agent.post('/api/jobs').send({ companyName: 'AiCo', title: 'Dev', jobUrl: 'https://aico.com/dev' })).body.data;
    const app = (await agent.post('/api/applications').send({ jobId: job._id })).body.data;

    const res = await agent.post('/api/emails/ai-draft').send({ applicationId: app._id, kind: 'application' });
    expect(res.status).toBe(501);
    expect(res.body.error.message).toMatch(/AI_PROVIDER|AI_API_KEY/);
  });

  it('flags missing recruiter/job/profile facts instead of letting the model invent them', () => {
    const { missingInfo, facts } = aiEmailDraftService.buildFacts({
      profile: { name: 'Kanita Verma', skills: [] },
      job: { title: 'Backend Developer', description: '' },
      company: { name: 'Staffbees' },
      recruiter: null,
    });

    expect(missingInfo.some((m) => /recruiter name/i.test(m))).toBe(true);
    expect(missingInfo.some((m) => /recruiter email/i.test(m))).toBe(true);
    expect(missingInfo.some((m) => /job description/i.test(m))).toBe(true);
    expect(missingInfo.some((m) => /no skills/i.test(m))).toBe(true);
    expect(facts.companyName).toBe('Staffbees');
  });

  it('never tells the model to invent facts, and only includes verified data in the prompt', () => {
    const { facts } = aiEmailDraftService.buildFacts({
      profile: { name: 'Kanita Verma', skills: ['Node.js', 'React'] },
      job: { title: 'Backend Developer', description: 'Build APIs' },
      company: { name: 'Staffbees' },
      recruiter: { name: 'Priya', designation: 'HR' },
    });
    const prompt = aiEmailDraftService.buildPrompt({ facts, kind: 'application' });

    expect(prompt).toMatch(/never invent/i);
    expect(prompt).toContain('Node.js, React');
    expect(prompt).toContain('Priya');
    expect(prompt).toContain('Staffbees');
  });

  it('never guesses a reply classification when AI is not configured', async () => {
    const classification = await aiEmailDraftService.classifyReply('Thanks, we will review your application.');
    expect(classification).toBe('unclassified');
  });
});
