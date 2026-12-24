const { newAgent, registerAndLogin } = require('./helpers');

describe('Auth - single-user bootstrap', () => {
  it('registers the first user and sets an auth cookie', async () => {
    const agent = newAgent();
    const res = await registerAndLogin(agent);
    expect(res.status).toBe(201);
    expect(res.body.data.user.email).toBe('kanita@example.com');

    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.data.user.email).toBe('kanita@example.com');
  });

  it('refuses a second registration once an owner account exists', async () => {
    const agent = newAgent();
    await registerAndLogin(agent);

    const second = await newAgent().post('/api/auth/register').send({
      email: 'someoneelse@example.com',
      password: 'AnotherPass123',
      name: 'Someone Else',
    });
    expect(second.status).toBe(403);
  });

  it('rejects login with a wrong password', async () => {
    const agent = newAgent();
    await registerAndLogin(agent);

    const badLogin = await newAgent().post('/api/auth/login').send({ email: 'kanita@example.com', password: 'wrong-password' });
    expect(badLogin.status).toBe(401);
  });

  it('blocks private routes without a session', async () => {
    const res = await newAgent().get('/api/jobs');
    expect(res.status).toBe(401);
  });
});
