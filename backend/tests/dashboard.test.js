const { newAgent, registerAndLogin } = require('./helpers');

describe('Dashboard - real data only', () => {
  let agent;

  beforeEach(async () => {
    agent = newAgent();
    await registerAndLogin(agent);
  });

  it('shows all-zero, empty-state numbers with no data', async () => {
    const res = await agent.get('/api/dashboard/summary');
    expect(res.status).toBe(200);
    expect(res.body.data.jobs.discoveredTotal).toBe(0);
    expect(res.body.data.applications.submittedTotal).toBe(0);
    expect(res.body.data.lastDataSyncAt).toBeNull();
  });

  it('matches known counts after creating jobs and applications', async () => {
    const jobA = (await agent.post('/api/jobs').send({ companyName: 'Empay Soft', title: 'React JS Developer', jobUrl: 'https://empaysoft.com/react', matchScore: 80 })).body.data;
    const jobB = (await agent.post('/api/jobs').send({ companyName: 'Staffbees', title: 'Node Developer', jobUrl: 'https://staffbees.com/node', matchScore: 40 })).body.data;
    await agent.post('/api/jobs').send({ companyName: 'Trynocode', title: 'Full Stack Developer', jobUrl: 'https://trynocode.com/fs', jobState: 'saved' });

    const appA = (await agent.post('/api/applications').send({ jobId: jobA._id })).body.data;
    await agent.patch(`/api/applications/${appA._id}/status`).send({ status: 'Applied' });

    const appB = (await agent.post('/api/applications').send({ jobId: jobB._id })).body.data;
    await agent.patch(`/api/applications/${appB._id}/status`).send({ status: 'Rejected' });

    const res = await agent.get('/api/dashboard/summary');
    expect(res.body.data.jobs.discoveredTotal).toBe(3);
    expect(res.body.data.jobs.matchingTotal).toBe(1); // only jobA >= 60 threshold
    expect(res.body.data.jobs.savedTotal).toBe(1);
    expect(res.body.data.applications.submittedTotal).toBe(2); // neither is Draft/Ready to Apply
    expect(res.body.data.applications.rejectedTotal).toBe(1);
    expect(res.body.data.applications.statusBreakdown.Applied).toBe(1);
    expect(res.body.data.applications.statusBreakdown.Rejected).toBe(1);
  });

  it('does not count a saved job as an application', async () => {
    await agent.post('/api/jobs').send({ companyName: 'GammaEdge', title: 'PM', jobUrl: 'https://gammaedge.com/pm', jobState: 'saved' });
    const res = await agent.get('/api/dashboard/summary');
    expect(res.body.data.jobs.savedTotal).toBe(1);
    expect(res.body.data.applications.submittedTotal).toBe(0);
  });

  it('does not count a failed email as sent in the awaiting-response metric', async () => {
    const job = (await agent.post('/api/jobs').send({ companyName: 'Agal Apps', title: 'Backend Dev', jobUrl: 'https://agalapps.com/backend' })).body.data;
    const app = (await agent.post('/api/applications').send({ jobId: job._id })).body.data;
    const draft = await agent.post('/api/emails/drafts').send({ applicationId: app._id, to: 'hr@agalapps.com', subject: 'Application' });
    await agent.post(`/api/emails/${draft.body.data._id}/mark-failed`).send({ failureReason: 'bounced' });

    const res = await agent.get('/api/dashboard/summary');
    expect(res.body.data.emails.awaitingResponseTotal).toBe(0);
  });
});
