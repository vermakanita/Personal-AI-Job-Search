const { newAgent, registerAndLogin } = require('./helpers');

describe('Jobs - creation and duplicate detection', () => {
  let agent;

  beforeEach(async () => {
    agent = newAgent();
    await registerAndLogin(agent);
  });

  it('creates a job with a valid URL, creating its company on the fly', async () => {
    const res = await agent.post('/api/jobs').send({
      companyName: 'Bombay Softwares',
      title: 'SDE-1 Node.js Developer',
      jobUrl: 'https://bombaysoftwares.com/careers/sde1-node?utm_source=linkedin',
      source: 'company_career_page',
      location: 'Remote',
      workMode: 'remote',
    });

    expect(res.status).toBe(201);
    expect(res.body.data.title).toBe('SDE-1 Node.js Developer');
    expect(res.body.data.normalizedJobUrl).toBe('bombaysoftwares.com/careers/sde1-node');
    expect(res.body.data.companyId).toBeTruthy();
  });

  it('detects a duplicate job URL (tracking params stripped) and blocks re-creation', async () => {
    const first = await agent.post('/api/jobs').send({
      companyName: 'GammaEdge Technologies',
      title: 'IT Project Coordinator',
      jobUrl: 'https://gammaedge.com/jobs/it-pc-42',
    });
    expect(first.status).toBe(201);

    const duplicate = await agent.post('/api/jobs').send({
      companyName: 'GammaEdge Technologies',
      title: 'IT Project Coordinator',
      jobUrl: 'https://gammaedge.com/jobs/it-pc-42?utm_source=newsletter&ref=abc',
    });

    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.details.existing._id).toBe(first.body.data._id);
  });

  it('allows an explicit force-create past the duplicate check', async () => {
    const first = await agent.post('/api/jobs').send({
      companyName: 'Trynocode',
      title: 'Node.js Developer',
      jobUrl: 'https://trynocode.com/careers/node-1',
    });
    expect(first.status).toBe(201);

    const forced = await agent.post('/api/jobs').send({
      companyName: 'Trynocode',
      title: 'Node.js Developer',
      jobUrl: 'https://trynocode.com/careers/node-1',
      force: true,
    });
    expect(forced.status).toBe(201);
    expect(forced.body.data._id).not.toBe(first.body.data._id);
  });

  it('lists only non-archived jobs by default', async () => {
    const job = await agent.post('/api/jobs').send({ companyName: 'Empay Soft', title: 'React JS Developer', jobUrl: 'https://empaysoft.com/react' });
    await agent.post(`/api/jobs/${job.body.data._id}/archive`);

    const list = await agent.get('/api/jobs');
    expect(list.status).toBe(200);
    expect(list.body.data.find((j) => j._id === job.body.data._id)).toBeUndefined();

    const withArchived = await agent.get('/api/jobs?includeArchived=true');
    expect(withArchived.body.data.find((j) => j._id === job.body.data._id)).toBeTruthy();
  });
});
