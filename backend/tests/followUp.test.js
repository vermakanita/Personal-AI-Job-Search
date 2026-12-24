const { newAgent, registerAndLogin } = require('./helpers');

async function createApplication(agent, { companyName = 'XEBO.ai', title = 'Full Stack Developer', jobUrl = 'https://xebo.ai/careers/fs-1' } = {}) {
  const job = (await agent.post('/api/jobs').send({ companyName, title, jobUrl })).body.data;
  const app = (await agent.post('/api/applications').send({ jobId: job._id })).body.data;
  await agent.patch(`/api/applications/${app._id}/status`).send({ status: 'Applied' });
  return app;
}

describe('Follow-up policy - hard cap of 2, enforced server-side', () => {
  let agent;

  beforeEach(async () => {
    agent = newAgent();
    await registerAndLogin(agent);
  });

  it('allows follow-up number 1', async () => {
    const app = await createApplication(agent);
    const res = await agent.post(`/api/applications/${app._id}/follow-ups`).send({ outcome: 'sent' });
    expect(res.status).toBe(200);
    expect(res.body.data.followUpCount).toBe(1);
  });

  it('allows follow-up number 2', async () => {
    const app = await createApplication(agent);
    await agent.post(`/api/applications/${app._id}/follow-ups`).send({ outcome: 'sent' });
    const res = await agent.post(`/api/applications/${app._id}/follow-ups`).send({ outcome: 'sent' });
    expect(res.status).toBe(200);
    expect(res.body.data.followUpCount).toBe(2);
  });

  it('rejects follow-up number 3', async () => {
    const app = await createApplication(agent);
    await agent.post(`/api/applications/${app._id}/follow-ups`).send({ outcome: 'sent' });
    await agent.post(`/api/applications/${app._id}/follow-ups`).send({ outcome: 'sent' });
    const third = await agent.post(`/api/applications/${app._id}/follow-ups`).send({ outcome: 'sent' });

    expect(third.status).toBe(409);
    const check = await agent.get(`/api/applications/${app._id}`);
    expect(check.body.data.application.followUpCount).toBe(2);
  });

  it('counts a failed attempt against the cap too, so retries cannot bypass it', async () => {
    const app = await createApplication(agent);
    const failed1 = await agent.post(`/api/applications/${app._id}/follow-ups`).send({ outcome: 'failed', failureReason: 'bounced' });
    const failed2 = await agent.post(`/api/applications/${app._id}/follow-ups`).send({ outcome: 'failed', failureReason: 'bounced again' });
    expect(failed1.body.data.followUpCount).toBe(1);
    expect(failed2.body.data.followUpCount).toBe(2);

    const third = await agent.post(`/api/applications/${app._id}/follow-ups`).send({ outcome: 'sent' });
    expect(third.status).toBe(409);
  });

  it('stops follow-ups after a recruiter reply is logged', async () => {
    const app = await createApplication(agent);
    await agent.post('/api/emails/received').send({ applicationId: app._id, from: 'hr@xebo.ai', subject: 'Re: your application', body: 'Thanks, we will review.' });

    const attempt = await agent.post(`/api/applications/${app._id}/follow-ups`).send({ outcome: 'sent' });
    expect(attempt.status).toBe(409);

    const check = await agent.get(`/api/applications/${app._id}`);
    expect(check.body.data.application.followUpsPaused).toBe(true);
  });

  it('stops follow-ups after an interview is scheduled', async () => {
    const app = await createApplication(agent);
    const interviewDate = new Date(Date.now() + 3 * 86400000).toISOString();
    await agent.post('/api/interviews').send({ applicationId: app._id, interviewDate, interviewType: 'technical' });

    const attempt = await agent.post(`/api/applications/${app._id}/follow-ups`).send({ outcome: 'sent' });
    expect(attempt.status).toBe(409);

    const check = await agent.get(`/api/applications/${app._id}`);
    expect(check.body.data.application.status).toBe('Interview Scheduled');
    expect(check.body.data.application.followUpsPaused).toBe(true);
  });
});
