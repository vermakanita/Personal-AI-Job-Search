process.env.AI_PROVIDER = 'anthropic';
process.env.AI_API_KEY = 'test-ai-key';

afterAll(() => {
  delete process.env.AI_PROVIDER;
  delete process.env.AI_API_KEY;
});

jest.mock('../src/services/aiService', () => ({
  ...jest.requireActual('../src/services/aiService'),
  callModel: jest.fn(),
}));

const aiService = require('../src/services/aiService');
const { matchJob } = require('../src/services/aiJobMatchService');

const input = { profile: { skills: ['Node.js'] }, job: { title: 'Backend Developer', companyName: 'Acme' } };

describe('aiJobMatchService', () => {
  beforeEach(() => aiService.callModel.mockReset());

  it('retries once when the response is cut off', async () => {
    aiService.callModel
      .mockResolvedValueOnce('{"matchScore": 85, "explanation": "The cand')
      .mockResolvedValueOnce('{"matchScore": 85, "explanation": "Good fit", "matchingSkills": ["Node.js"], "missingSkills": []}');
    expect((await matchJob(input)).matchScore).toBe(85);
  });

  it('leaves the job unscored, never a made-up number, when both attempts fail', async () => {
    aiService.callModel.mockResolvedValue('{"matchScore": 85, "expl');
    const result = await matchJob(input);
    expect(result.matchScore).toBeNull();
    expect(aiService.callModel).toHaveBeenCalledTimes(2);
  });
});
