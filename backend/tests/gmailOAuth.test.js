// Must be set before helpers/app (and therefore config/env.js) are required.
process.env.GOOGLE_CLIENT_ID = 'test-client-id.apps.googleusercontent.com';
process.env.GOOGLE_CLIENT_SECRET = 'test-client-secret';
process.env.GOOGLE_REDIRECT_URI = 'http://localhost:5000/api/integrations/gmail/callback';
process.env.TOKEN_ENCRYPTION_KEY = 'b'.repeat(64);

// With --runInBand all test files share one Node process, so process.env
// changes here would otherwise leak into whichever file runs next (Jest
// resets the module/require cache per file, but never process.env itself).
afterAll(() => {
  delete process.env.GOOGLE_CLIENT_ID;
  delete process.env.GOOGLE_CLIENT_SECRET;
  delete process.env.GOOGLE_REDIRECT_URI;
  delete process.env.TOKEN_ENCRYPTION_KEY;
});

// Network calls (token exchange, revoke) are mocked; URL-building and
// client-construction are real googleapis code (no network involved there).
jest.mock('../src/services/googleOAuthService', () => {
  const actual = jest.requireActual('../src/services/googleOAuthService');
  return {
    ...actual,
    exchangeCodeForTokens: jest.fn(),
    revokeToken: jest.fn().mockResolvedValue(undefined),
  };
});
jest.mock('../src/services/gmailService', () => ({
  ...jest.requireActual('../src/services/gmailService'),
  getProfileEmail: jest.fn(),
}));

const { newAgent, registerAndLogin } = require('./helpers');
const googleOAuthService = require('../src/services/googleOAuthService');
const gmailService = require('../src/services/gmailService');
const IntegrationAccount = require('../src/models/IntegrationAccount');

describe('Gmail OAuth - connect, callback, disconnect', () => {
  let agent;

  beforeEach(async () => {
    jest.clearAllMocks();
    agent = newAgent();
    await registerAndLogin(agent);
  });

  it('redirects to a real Google consent URL with the right scopes and a state param', async () => {
    const res = await agent.get('/api/integrations/gmail/connect');
    expect(res.status).toBe(302);
    const location = new URL(res.headers.location);
    expect(location.hostname).toBe('accounts.google.com');
    expect(location.searchParams.get('client_id')).toBe('test-client-id.apps.googleusercontent.com');
    expect(location.searchParams.get('scope')).toContain('gmail.send');
    expect(location.searchParams.get('scope')).toContain('gmail.readonly');
    expect(location.searchParams.get('state')).toBeTruthy();
  });

  it('completes the callback, stores an ENCRYPTED token (never plaintext), and reports connected', async () => {
    const connectRes = await agent.get('/api/integrations/gmail/connect');
    const state = new URL(connectRes.headers.location).searchParams.get('state');

    googleOAuthService.exchangeCodeForTokens.mockResolvedValue({
      access_token: 'ya29.fake-access-token',
      refresh_token: '1//fake-refresh-token',
      expiry_date: Date.now() + 3600000,
    });
    gmailService.getProfileEmail.mockResolvedValue('kanita@gmail.com');

    const callbackRes = await agent.get(`/api/integrations/gmail/callback?code=fake-code&state=${state}`);
    expect(callbackRes.status).toBe(302);
    expect(callbackRes.headers.location).toContain('gmail=connected');

    const status = await agent.get('/api/integrations');
    expect(status.body.data.gmail.connectionStatus).toBe('connected');
    expect(status.body.data.gmail.accountEmail).toBe('kanita@gmail.com');
    expect(status.body.data.gmail.encryptedTokenReference).toBeUndefined(); // never sent to the client

    const stored = await IntegrationAccount.findOne({ provider: 'gmail' }).lean();
    expect(stored.encryptedTokenReference).not.toContain('fake-refresh-token');
    expect(stored.encryptedTokenReference).not.toContain('fake-access-token');
  });

  it('rejects a callback with a missing/invalid state (CSRF protection)', async () => {
    const res = await agent.get('/api/integrations/gmail/callback?code=fake-code&state=not-a-real-state');
    expect(res.status).toBe(302);
    expect(res.headers.location).toContain('gmail=error');
    expect(googleOAuthService.exchangeCodeForTokens).not.toHaveBeenCalled();
  });

  it('redirects with gmail=denied when the user cancels consent', async () => {
    const res = await agent.get('/api/integrations/gmail/callback?error=access_denied');
    expect(res.status).toBe(302);
    expect(res.headers.location).toContain('gmail=denied');
  });

  it('disconnects, attempts to revoke the token, and clears the stored credentials', async () => {
    const connectRes = await agent.get('/api/integrations/gmail/connect');
    const state = new URL(connectRes.headers.location).searchParams.get('state');
    googleOAuthService.exchangeCodeForTokens.mockResolvedValue({
      access_token: 'ya29.fake',
      refresh_token: '1//fake-refresh',
      expiry_date: Date.now() + 3600000,
    });
    gmailService.getProfileEmail.mockResolvedValue('kanita@gmail.com');
    await agent.get(`/api/integrations/gmail/callback?code=fake&state=${state}`);

    const res = await agent.post('/api/integrations/gmail/disconnect');
    expect(res.status).toBe(200);
    expect(res.body.data.disconnected).toBe(true);
    expect(googleOAuthService.revokeToken).toHaveBeenCalledWith('1//fake-refresh');

    const stored = await IntegrationAccount.findOne({ provider: 'gmail' }).lean();
    expect(stored.connectionStatus).toBe('not_connected');
    expect(stored.encryptedTokenReference).toBe('');
  });
});
