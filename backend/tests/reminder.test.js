const { newAgent, registerAndLogin } = require('./helpers');

describe('Reminders', () => {
  let agent;

  beforeEach(async () => {
    agent = newAgent();
    await registerAndLogin(agent);
  });

  it('creates and completes a reminder', async () => {
    const created = await agent.post('/api/reminders').send({
      title: 'Follow up with Staffbees',
      reminderAt: new Date(Date.now() + 86400000).toISOString(),
      priority: 'high',
    });
    expect(created.status).toBe(201);
    expect(created.body.data.status).toBe('pending');

    const completed = await agent.patch(`/api/reminders/${created.body.data._id}/status`).send({ status: 'completed' });
    expect(completed.status).toBe(200);
    expect(completed.body.data.status).toBe('completed');
  });

  it('prevents a duplicate pending reminder for the same related event', async () => {
    const jobRes = await agent.post('/api/jobs').send({ companyName: 'Tech Aventure', title: 'Backend Node.js Developer', jobUrl: 'https://techaventure.com/careers/node' });
    const relatedId = jobRes.body.data._id;

    const first = await agent.post('/api/reminders').send({
      title: 'Check job status',
      relatedType: 'job',
      relatedId,
      reminderAt: new Date(Date.now() + 86400000).toISOString(),
    });
    expect(first.status).toBe(201);

    const duplicate = await agent.post('/api/reminders').send({
      title: 'Check job status',
      relatedType: 'job',
      relatedId,
      reminderAt: new Date(Date.now() + 2 * 86400000).toISOString(),
    });
    expect(duplicate.status).toBe(409);
  });

  it('snoozes a reminder to a new date and keeps it pending', async () => {
    const created = await agent.post('/api/reminders').send({
      title: 'Prep for interview',
      reminderAt: new Date(Date.now() + 86400000).toISOString(),
    });
    const snoozeUntil = new Date(Date.now() + 3 * 86400000).toISOString();
    const snoozed = await agent.patch(`/api/reminders/${created.body.data._id}/status`).send({ status: 'snoozed', snoozeUntil });

    expect(snoozed.status).toBe(200);
    expect(snoozed.body.data.status).toBe('pending');
    expect(new Date(snoozed.body.data.reminderAt).toISOString()).toBe(snoozeUntil);
  });
});
