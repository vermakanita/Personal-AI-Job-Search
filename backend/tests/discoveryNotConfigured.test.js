const { newAgent, registerAndLogin } = require('./helpers');

describe('Job discovery - honest "not configured" behavior', () => {
  let agent;

  beforeEach(async () => {
    agent = newAgent();
    await registerAndLogin(agent);
  });

  it('reports the job provider as not configured rather than pretending it works', async () => {
    const res = await agent.get('/api/discovery/config');
    expect(res.status).toBe(200);
    expect(res.body.data.jobProviderConfigured).toBe(false);
  });

  it('responds 501 (never fabricates results) when run-now is called with no provider configured', async () => {
    const res = await agent.post('/api/discovery/run-now');
    expect(res.status).toBe(501);
    expect(res.body.error.message).toMatch(/ADZUNA_APP_ID|ADZUNA_APP_KEY/);
  });
});
