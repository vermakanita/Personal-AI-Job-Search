const { newAgent, registerAndLogin } = require('./helpers');

describe('Interviews and question bank', () => {
  let agent;
  let application;

  beforeEach(async () => {
    agent = newAgent();
    await registerAndLogin(agent);
    const job = (await agent.post('/api/jobs').send({ companyName: 'Infosys Pune', title: 'Associate Engineer', jobUrl: 'https://infosys.com/careers/ae-1' })).body.data;
    application = (await agent.post('/api/applications').send({ jobId: job._id })).body.data;
  });

  it('creates an interview linked to the application and company', async () => {
    const res = await agent.post('/api/interviews').send({
      applicationId: application._id,
      interviewType: 'coding',
      interviewDate: new Date(Date.now() + 86400000).toISOString(),
      mode: 'online',
    });
    expect(res.status).toBe(201);
    expect(res.body.data.applicationId).toBe(application._id);
    expect(res.body.data.companyId).toBe(application.companyId);
  });

  it('adds questions to an interview and keeps the original answer intact after an improved-answer edit', async () => {
    const interview = (await agent.post('/api/interviews').send({
      applicationId: application._id,
      interviewDate: new Date(Date.now() + 86400000).toISOString(),
    })).body.data;

    const question = (await agent.post(`/api/interviews/${interview._id}/questions`).send({
      question: 'Explain the event loop in Node.js',
      category: 'Node.js',
      originalAnswer: 'It processes callbacks one at a time using a queue.',
      difficulty: 'medium',
    })).body.data;

    const updated = await agent.put(`/api/interview-questions/${question._id}`).send({
      improvedAnswer: 'The event loop has distinct phases (timers, I/O callbacks, poll, check, close) and processes the microtask queue between phases.',
      evaluation: 'Good basic understanding, missing phase detail.',
    });

    expect(updated.status).toBe(200);
    expect(updated.body.data.originalAnswer).toBe('It processes callbacks one at a time using a queue.');
    expect(updated.body.data.improvedAnswer).toContain('distinct phases');

    const detail = await agent.get(`/api/interviews/${interview._id}`);
    expect(detail.body.data.questions).toHaveLength(1);
  });
});
