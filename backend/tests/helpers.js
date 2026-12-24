const request = require('supertest');
const app = require('../src/app');

async function registerAndLogin(agent, overrides = {}) {
  const payload = {
    email: 'kanita@example.com',
    password: 'StrongPass123',
    name: 'Kanita Verma',
    ...overrides,
  };
  const res = await agent.post('/api/auth/register').send(payload);
  return res;
}

function newAgent() {
  return request.agent(app);
}

module.exports = { newAgent, registerAndLogin, app };
