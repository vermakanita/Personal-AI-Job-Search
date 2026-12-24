const { newAgent, registerAndLogin } = require('./helpers');

describe('Integrations - Gmail (not configured / not connected in this test env)', () => {
  let agent;

  beforeEach(async () => {
    agent = newAgent();
    await registerAndLogin(agent);
  });

  it('reports Gmail as not connected rather than pretending it works', async () => {
    const res = await agent.get('/api/integrations');
    expect(res.status).toBe(200);
    expect(res.body.data.gmail.connectionStatus).toBe('not_connected');
    expect(res.body.data.googleOAuthConfigured).toBe(false);
  });

  it('fails safely (no crash, no secret values leaked) when Gmail connect is attempted without credentials configured', async () => {
    const res = await agent.get('/api/integrations/gmail/connect');
    expect(res.status).toBe(501);
    // Naming which env vars to set is fine (helpful); an actual secret VALUE
    // must never appear - there is none configured here, so none should leak.
    expect(JSON.stringify(res.body)).not.toMatch(/GOCSPX-|ya29\.|1\/\/[0-9A-Za-z_-]{20,}/);
  });

  it('fails safely (400, clear message, no crash) when a sync is attempted with no account connected', async () => {
    const res = await agent.post('/api/integrations/gmail/sync');
    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/not connected/i);
  });

  it('disconnect is a safe no-op when nothing was ever connected', async () => {
    const res = await agent.post('/api/integrations/gmail/disconnect');
    expect(res.status).toBe(200);
    expect(res.body.data.disconnected).toBe(true);
  });
});
