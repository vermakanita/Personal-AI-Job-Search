process.env.AI_PROVIDER = 'anthropic';
process.env.AI_API_KEY = 'test-ai-key';

afterAll(() => {
  delete process.env.AI_PROVIDER;
  delete process.env.AI_API_KEY;
});

jest.mock('../src/services/jobProviders/adzuna', () => ({
  isConfigured: () => true,
  assertConfigured: () => {},
  searchJobsWorldwide: jest.fn(),
}));

jest.mock('../src/services/aiJobMatchService', () => ({
  matchJob: jest.fn(),
}));

jest.mock('../src/services/aiEmailDraftService', () => ({
  ...jest.requireActual('../src/services/aiEmailDraftService'),
  draftEmail: jest.fn().mockResolvedValue({ subject: 'Application for the role', body: 'Dear Hiring Manager, ...', missingInfo: [], aiGenerated: true }),
}));

const { newAgent, registerAndLogin } = require('./helpers');
const adzuna = require('../src/services/jobProviders/adzuna');
const aiJobMatchService = require('../src/services/aiJobMatchService');
const Job = require('../src/models/Job');
const Profile = require('../src/models/Profile');

describe('Automated job discovery', () => {
  let agent;

  beforeEach(async () => {
    jest.clearAllMocks();
    agent = newAgent();
    await registerAndLogin(agent);
    await agent.put('/api/profile').send({ targetRoles: ['Backend Developer'], preferredLocations: ['Remote'] });
  });

  it('discovers new jobs, scores them with AI, and skips duplicates', async () => {
    // Seed one job that already exists, so the discovery run should treat
    // a same-URL posting as a duplicate, not a new job.
    const existingJobRes = await agent.post('/api/jobs').send({ companyName: 'Adzuna Co', title: 'Backend Developer', jobUrl: 'https://jobs.example.com/already-known' });
    void existingJobRes;

    adzuna.searchJobsWorldwide.mockResolvedValue([
      { sourceJobId: 's1', title: 'Backend Developer', companyName: 'Adzuna Co', description: 'Node.js role', location: 'Remote', country: 'in', jobUrl: 'https://jobs.example.com/already-known', salaryMin: null, salaryMax: null },
      { sourceJobId: 's2', title: 'Senior Backend Engineer', companyName: 'NewCo Ltd', description: 'Contact hr@newco.com to apply.', location: 'Remote', country: 'in', jobUrl: 'https://jobs.example.com/new-role', salaryMin: null, salaryMax: null },
    ]);
    aiJobMatchService.matchJob.mockResolvedValue({ matchScore: 85, explanation: 'Strong match', matchingSkills: ['Node.js'], missingSkills: [] });

    const res = await agent.post('/api/discovery/run-now');
    expect(res.status).toBe(200);
    expect(res.body.data.counts.fetched).toBe(2);
    expect(res.body.data.counts.duplicates).toBe(1);
    expect(res.body.data.counts.newJobs).toBe(1);

    const newJob = await Job.findOne({ title: 'Senior Backend Engineer' });
    expect(newJob.discoveredBy).toBe('ai_auto');
    expect(newJob.matchScore).toBe(85);
    expect(newJob.matchingSkills).toContain('Node.js');
  });

  it('searches every target role, not just the first', async () => {
    await agent.put('/api/profile').send({ targetRoles: ['Full stack developer', 'Backend developer'] });
    adzuna.searchJobsWorldwide.mockResolvedValue([]);

    await agent.post('/api/discovery/run-now');
    expect(adzuna.searchJobsWorldwide.mock.calls.map(([args]) => args.keywords)).toEqual(['Full stack developer', 'Backend developer']);
  });

  it('scores a previously unscored job when it shows up again', async () => {
    adzuna.searchJobsWorldwide.mockResolvedValue([
      { sourceJobId: 's8', title: 'API Developer', companyName: 'RetryCo', description: 'Node.js role', location: 'Remote', country: 'in', jobUrl: 'https://jobs.example.com/retry', salaryMin: null, salaryMax: null },
    ]);
    aiJobMatchService.matchJob.mockResolvedValueOnce({ matchScore: null, explanation: 'AI matching failed', matchingSkills: [], missingSkills: [] });
    await agent.post('/api/discovery/run-now');

    aiJobMatchService.matchJob.mockResolvedValue({ matchScore: 80, explanation: 'Good fit', matchingSkills: ['Node.js'], missingSkills: [] });
    const second = await agent.post('/api/discovery/run-now');
    expect(second.body.data.counts).toMatchObject({ newJobs: 0, duplicates: 1, blockedNoEmail: 1 });
    expect((await Job.findOne({ title: 'API Developer' })).matchScore).toBe(80);

    await agent.post('/api/discovery/run-now');
    expect(aiJobMatchService.matchJob).toHaveBeenCalledTimes(2);
  });

  it('auto-applies when automation is on, a genuine email is in the description, and the match score clears the threshold', async () => {
    await agent.put('/api/profile').send({ automation: { enabled: true, matchScoreThreshold: 70, dailySendCap: 10 } });

    adzuna.searchJobsWorldwide.mockResolvedValue([
      { sourceJobId: 's3', title: 'Node Developer', companyName: 'HireMe Inc', description: 'Great role. Send your resume to careers@hireme.com.', location: 'Remote', country: 'in', jobUrl: 'https://jobs.example.com/hireme', salaryMin: null, salaryMax: null },
    ]);
    aiJobMatchService.matchJob.mockResolvedValue({ matchScore: 90, explanation: 'Great fit', matchingSkills: ['Node.js'], missingSkills: [] });

    const res = await agent.post('/api/discovery/run-now');
    expect(res.body.data.counts.applied).toBe(1);

    const job = await Job.findOne({ title: 'Node Developer' });
    expect(job.autoApplyStatus).toBe('applied');
    expect(job.hrEmail).toBe('careers@hireme.com');
    expect(job.hrEmailSource).toBe('job_description');
    expect(job.jobState).toBe('applied');
  });

  it('blocks auto-apply (never guesses) when no genuine HR email can be found', async () => {
    await agent.put('/api/profile').send({ automation: { enabled: true, matchScoreThreshold: 70 } });

    adzuna.searchJobsWorldwide.mockResolvedValue([
      { sourceJobId: 's4', title: 'Frontend Developer', companyName: 'NoEmailCo', description: 'Apply through our careers portal.', location: 'Remote', country: 'in', jobUrl: 'https://jobs.example.com/noemail', salaryMin: null, salaryMax: null },
    ]);
    aiJobMatchService.matchJob.mockResolvedValue({ matchScore: 95, explanation: 'Great fit', matchingSkills: [], missingSkills: [] });

    const res = await agent.post('/api/discovery/run-now');
    expect(res.body.data.counts.blockedNoEmail).toBe(1);
    expect(res.body.data.counts.applied).toBe(0);

    const job = await Job.findOne({ title: 'Frontend Developer' });
    expect(job.autoApplyStatus).toBe('blocked_no_email');
    expect(job.hrEmail).toBe('');

    const Application = require('../src/models/Application');
    const count = await Application.countDocuments({ jobId: job._id });
    expect(count).toBe(0); // never fabricate an application without a real contact
  });

  it('skips low-match jobs without ever attempting to apply', async () => {
    await agent.put('/api/profile').send({ automation: { enabled: true, matchScoreThreshold: 70 } });

    adzuna.searchJobsWorldwide.mockResolvedValue([
      { sourceJobId: 's5', title: 'Unrelated Role', companyName: 'MismatchCo', description: 'Contact hr@mismatchco.com', location: 'Remote', country: 'in', jobUrl: 'https://jobs.example.com/mismatch', salaryMin: null, salaryMax: null },
    ]);
    aiJobMatchService.matchJob.mockResolvedValue({ matchScore: 20, explanation: 'Poor fit', matchingSkills: [], missingSkills: ['Everything'] });

    const res = await agent.post('/api/discovery/run-now');
    expect(res.body.data.counts.skippedLowMatch).toBe(1);

    const job = await Job.findOne({ title: 'Unrelated Role' });
    expect(job.autoApplyStatus).toBe('skipped_low_match');
    expect(job.hrEmail).toBe(''); // never even looked, since it wasn't going to apply anyway
  });

  it('never sends anything when automation is turned off, even with a good match and a real email', async () => {
    const profile = await Profile.findOne().sort({ createdAt: -1 });
    expect(profile.automation.enabled).toBe(false); // default off

    adzuna.searchJobsWorldwide.mockResolvedValue([
      { sourceJobId: 's6', title: 'Platform Engineer', companyName: 'OffCo', description: 'Contact hr@offco.com', location: 'Remote', country: 'in', jobUrl: 'https://jobs.example.com/offco', salaryMin: null, salaryMax: null },
    ]);
    aiJobMatchService.matchJob.mockResolvedValue({ matchScore: 95, explanation: 'Great fit', matchingSkills: [], missingSkills: [] });

    const res = await agent.post('/api/discovery/run-now');
    expect(res.body.data.counts.applied).toBe(0);

    const job = await Job.findOne({ title: 'Platform Engineer' });
    expect(job.autoApplyStatus).toBe('not_attempted');
    expect(job.hrEmail).toBe('hr@offco.com'); // still discovered and shown, just not sent
  });

  it('stops auto-applying once the daily send cap is reached', async () => {
    await agent.put('/api/profile').send({ automation: { enabled: true, matchScoreThreshold: 70, dailySendCap: 1 } });

    const Application = require('../src/models/Application');
    const Job = require('../src/models/Job');
    const Company = require('../src/models/Company');
    const profile = await Profile.findOne().sort({ createdAt: -1 });
    const company = await Company.create({ userId: profile.userId, name: 'CapFillerCo', normalizedName: 'capfillerco' });
    const job = await Job.create({ userId: profile.userId, companyId: company._id, title: 'Filler', jobUrl: 'https://example.com/filler' });
    // One auto-application already "sent" today fills the cap of 1.
    await Application.create({ userId: profile.userId, profileId: profile._id, jobId: job._id, companyId: company._id, source: 'ai_auto', status: 'Email Sent' });

    adzuna.searchJobsWorldwide.mockResolvedValue([
      { sourceJobId: 's7', title: 'Capped Role', companyName: 'CapCo', description: 'Contact hr@capco.com', location: 'Remote', country: 'in', jobUrl: 'https://jobs.example.com/capco', salaryMin: null, salaryMax: null },
    ]);
    aiJobMatchService.matchJob.mockResolvedValue({ matchScore: 95, explanation: 'Great fit', matchingSkills: [], missingSkills: [] });

    const res = await agent.post('/api/discovery/run-now');
    expect(res.body.data.counts.skippedCapReached).toBe(1);

    const cappedJob = await Job.findOne({ title: 'Capped Role' });
    expect(cappedJob.autoApplyStatus).toBe('skipped_cap_reached');
  });
});
