const { newAgent, registerAndLogin } = require('./helpers');

async function createJob(agent, overrides = {}) {
  const res = await agent.post('/api/jobs').send({
    companyName: 'Staffbees',
    title: 'Backend Node.js Developer',
    jobUrl: 'https://staffbees.com/careers/backend-node',
    ...overrides,
  });
  return res.body.data;
}

describe('Applications - creation and duplicate prevention', () => {
  let agent;

  beforeEach(async () => {
    agent = newAgent();
    await registerAndLogin(agent);
  });

  it('creates an application for a job and marks the job as applied', async () => {
    const job = await createJob(agent);
    const res = await agent.post('/api/applications').send({ jobId: job._id, applicationMethod: 'email' });

    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe('Draft');
    expect(res.body.data.followUpCount).toBe(0);
    expect(res.body.data.maxFollowUps).toBe(2);

    const jobAfter = await agent.get(`/api/jobs/${job._id}`);
    expect(jobAfter.body.data.job.jobState).toBe('applied');
  });

  it('blocks a duplicate application for the same job', async () => {
    const job = await createJob(agent);
    const first = await agent.post('/api/applications').send({ jobId: job._id });
    expect(first.status).toBe(201);

    const duplicate = await agent.post('/api/applications').send({ jobId: job._id });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.details.existing._id).toBe(first.body.data._id);
  });

  it('allows an explicit re-attempt and links it to the superseded application', async () => {
    const job = await createJob(agent);
    const first = await agent.post('/api/applications').send({ jobId: job._id });
    await agent.patch(`/api/applications/${first.body.data._id}/status`).send({ status: 'Closed' });

    const second = await agent.post('/api/applications').send({ jobId: job._id, force: true });
    expect(second.status).toBe(201);
    expect(second.body.data.attemptNumber).toBe(2);
    expect(second.body.data.supersedesApplicationId).toBe(first.body.data._id);
  });

  it('records a status timeline entry on every status change', async () => {
    const job = await createJob(agent);
    const app = (await agent.post('/api/applications').send({ jobId: job._id })).body.data;

    await agent.patch(`/api/applications/${app._id}/status`).send({ status: 'Applied' });
    const res = await agent.patch(`/api/applications/${app._id}/status`).send({ status: 'Shortlisted', note: 'Recruiter called' });

    expect(res.status).toBe(200);
    expect(res.body.data.statusHistory.length).toBeGreaterThanOrEqual(3); // created + Applied + Shortlisted
    expect(res.body.data.statusHistory.at(-1).note).toBe('Recruiter called');
  });
});
