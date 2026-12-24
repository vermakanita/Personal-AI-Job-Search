process.env.ADZUNA_APP_ID = 'test-app-id';
process.env.ADZUNA_APP_KEY = 'test-app-key';

afterAll(() => {
  delete process.env.ADZUNA_APP_ID;
  delete process.env.ADZUNA_APP_KEY;
  delete global.fetch;
});

const adzuna = require('../src/services/jobProviders/adzuna');

function fakeResponse(results) {
  return { ok: true, json: async () => ({ results }) };
}

describe('Adzuna provider - worldwide search', () => {
  it('resolves "all" to every supported country', () => {
    expect(adzuna.resolveCountries('all')).toEqual(adzuna.SUPPORTED_COUNTRIES);
  });

  it('resolves a comma-separated subset and ignores unsupported codes', () => {
    expect(adzuna.resolveCountries('in, us, not-a-country')).toEqual(['in', 'us']);
  });

  it('queries every resolved country and tags each result with its source country', async () => {
    const calledCountries = [];
    global.fetch = jest.fn((url) => {
      const country = new URL(url).pathname.split('/')[4];
      calledCountries.push(country);
      return Promise.resolve(fakeResponse([{ id: `${country}-1`, title: 'Dev', company: { display_name: 'Co' } }]));
    });

    const results = await adzuna.searchJobsWorldwide({ keywords: 'Developer', countries: ['in', 'us'] });
    expect(calledCountries.sort()).toEqual(['in', 'us']);
    expect(results.map((r) => r.country).sort()).toEqual(['in', 'us']);
  });

  it("keeps going when one country's request fails, instead of losing every other country's results", async () => {
    global.fetch = jest.fn((url) => {
      const country = new URL(url).pathname.split('/')[4];
      if (country === 'us') return Promise.resolve({ ok: false, status: 500, text: async () => 'boom' });
      return Promise.resolve(fakeResponse([{ id: `${country}-1`, title: 'Dev', company: { display_name: 'Co' } }]));
    });

    const results = await adzuna.searchJobsWorldwide({ keywords: 'Developer', countries: ['in', 'us', 'gb'] });
    expect(results.map((r) => r.country).sort()).toEqual(['gb', 'in']); // us failed, the rest still came through
  });

  // The "not configured -> throws before querying anything" regression is
  // covered end-to-end in tests/discoveryNotConfigured.test.js, where
  // ADZUNA_APP_ID/APP_KEY are genuinely unset from the start - env.js loads
  // once at require time, so flipping them mid-file here wouldn't actually
  // exercise the unconfigured path.
});
