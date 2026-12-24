const { newAgent, registerAndLogin } = require('./helpers');

async function createApplication(agent, suffix) {
  const job = (await agent.post('/api/jobs').send({ companyName: `Agal Apps ${suffix}`, title: 'Backend Developer', jobUrl: `https://agalapps.com/careers/${suffix}` })).body.data;
  return (await agent.post('/api/applications').send({ jobId: job._id })).body.data;
}

describe('Email history - failed sends and per-application linking', () => {
  let agent;

  beforeEach(async () => {
    agent = newAgent();
    await registerAndLogin(agent);
  });

  it('records a failed email without ever marking it as sent', async () => {
    const app = await createApplication(agent, 'a');
    const draft = await agent.post('/api/emails/drafts').send({ applicationId: app._id, to: 'hr@agalapps.com', subject: 'Application', body: 'Hello' });
    expect(draft.body.data.status).toBe('draft');

    const failed = await agent.post(`/api/emails/${draft.body.data._id}/mark-failed`).send({ failureReason: 'Mailbox does not exist' });
    expect(failed.status).toBe(200);
    expect(failed.body.data.status).toBe('failed');
    expect(failed.body.data.status).not.toBe('sent');
    expect(failed.body.data.failureReason).toBe('Mailbox does not exist');
  });

  it('refuses to record a sent email with no recipient', async () => {
    const app = await createApplication(agent, 'b');
    const res = await agent.post('/api/emails/send').send({ applicationId: app._id, to: '', subject: 'Application' });
    expect(res.status).toBe(400);
  });

  it('blocks a second application email for the same application unless forced', async () => {
    const app = await createApplication(agent, 'c');
    const first = await agent.post('/api/emails/send').send({ applicationId: app._id, to: 'hr@agalapps.com', subject: 'Application', emailType: 'application' });
    expect(first.status).toBe(200);

    const second = await agent.post('/api/emails/send').send({ applicationId: app._id, to: 'hr@agalapps.com', subject: 'Application again', emailType: 'application' });
    expect(second.status).toBe(409);
  });

  it('links each email to its own application only (gmailThreadId scoping)', async () => {
    const appA = await createApplication(agent, 'd');
    const appB = await createApplication(agent, 'e');

    await agent.post('/api/emails/send').send({ applicationId: appA._id, to: 'a@agalapps.com', subject: 'App A', emailType: 'application' });
    await agent.post('/api/emails/send').send({ applicationId: appB._id, to: 'b@agalapps.com', subject: 'App B', emailType: 'application' });

    const emailsA = await agent.get(`/api/applications/${appA._id}/emails`);
    const emailsB = await agent.get(`/api/applications/${appB._id}/emails`);

    expect(emailsA.body.data).toHaveLength(1);
    expect(emailsA.body.data[0].subject).toBe('App A');
    expect(emailsB.body.data).toHaveLength(1);
    expect(emailsB.body.data[0].subject).toBe('App B');
  });
});
