process.env.AI_PROVIDER = 'gemini';
process.env.AI_API_KEY = 'test-gemini-key';
process.env.AI_MODEL = 'gemini-test-model';

afterAll(() => {
  delete process.env.AI_PROVIDER;
  delete process.env.AI_API_KEY;
  delete process.env.AI_MODEL;
});

const aiService = require('../src/services/aiService');

describe('aiService - Gemini provider', () => {
  afterEach(() => {
    delete global.fetch;
  });

  it('is considered configured with AI_PROVIDER=gemini and a key set', () => {
    expect(aiService.isConfigured()).toBe(true);
  });

  it('calls the Gemini generateContent endpoint and extracts the text from the real response shape', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: '{"subject":"Hi","body":"Hello there"}' }] } }],
      }),
    });

    const result = await aiService.callModel('draft an email');

    expect(global.fetch).toHaveBeenCalledTimes(1);
    const [url, options] = global.fetch.mock.calls[0];
    expect(url).toContain('generativelanguage.googleapis.com/v1beta/models/gemini-test-model:generateContent');
    expect(url).toContain('key=test-gemini-key');
    const body = JSON.parse(options.body);
    expect(body.contents[0].parts[0].text).toBe('draft an email');

    expect(result).toBe('{"subject":"Hi","body":"Hello there"}');
  });

  it('throws a clear error when Gemini blocks the prompt instead of returning candidates', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ promptFeedback: { blockReason: 'SAFETY' } }),
    });

    await expect(aiService.callModel('anything')).rejects.toThrow(/SAFETY/);
  });

  it('throws when the HTTP request itself fails, never returning fabricated text', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 500, text: async () => 'server error' });

    await expect(aiService.callModel('anything')).rejects.toThrow(/AI provider request failed/);
  });
});

describe('aiService - callModelForJson (retries a truncated/malformed response once)', () => {
  afterEach(() => {
    delete global.fetch;
  });

  it('retries once and succeeds when the first response came back truncated', async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: '{"a": "truncated mid-strin' }] } }] }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: '{"a": "complete"}' }] } }] }) });

    const result = await aiService.callModelForJson('prompt');

    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(result).toEqual({ a: 'complete' });
  });

  it('gives up after exhausting retries and surfaces the actual raw response in the error', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: '{"a": "still truncated' }] } }] }) });

    await expect(aiService.callModelForJson('prompt')).rejects.toThrow(/still truncated/);
    expect(global.fetch).toHaveBeenCalledTimes(2); // 1 initial + 1 retry (maxRetries defaults to 1)
  });
});

describe('aiService - provider dispatch', () => {
  it('is not configured when AI_PROVIDER is empty, even with a key set', () => {
    const originalProvider = process.env.AI_PROVIDER;
    process.env.AI_PROVIDER = '';
    jest.resetModules();
    const freshAiService = require('../src/services/aiService');
    expect(freshAiService.isConfigured()).toBe(false);
    process.env.AI_PROVIDER = originalProvider;
    jest.resetModules();
  });
});
