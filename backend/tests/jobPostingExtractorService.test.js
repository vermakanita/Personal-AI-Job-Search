jest.mock('../src/services/aiService', () => ({
  callModelForJson: jest.fn(),
}));

const aiService = require('../src/services/aiService');
const { extractFromText, extractFromMedia } = require('../src/services/jobPostingExtractorService');

describe('jobPostingExtractorService', () => {
  afterEach(() => jest.clearAllMocks());

  it('extracts from pasted text, trims every field, and never invents a missing one', async () => {
    aiService.callModelForJson.mockResolvedValue({ jobTitle: ' Backend Developer ', companyName: ' Acme ', jobDescription: 'Build APIs.', jobUrl: '', hrEmail: '' });

    const result = await extractFromText('Acme is hiring a Backend Developer. Build APIs.');

    expect(result).toEqual({ jobTitle: 'Backend Developer', companyName: 'Acme', jobDescription: 'Build APIs.', jobUrl: '', hrEmail: '' });
    const [promptUsed, options] = aiService.callModelForJson.mock.calls[0];
    expect(promptUsed).toMatch(/Never invent, guess, or infer/);
    expect(promptUsed).toMatch(/Acme is hiring a Backend Developer/);
    expect(options).not.toHaveProperty('media');
  });

  it('passes a real HR email through untouched when the text actually contains one', async () => {
    aiService.callModelForJson.mockResolvedValue({ jobTitle: 'Dev', companyName: 'Acme', jobDescription: 'desc', jobUrl: '', hrEmail: 'hr@acme.com' });

    const result = await extractFromText('Dev role at Acme, email hr@acme.com to apply.');

    expect(result.hrEmail).toBe('hr@acme.com');
  });

  it('extractFromMedia forwards the exact mimeType/base64 to callModelForJson and defaults missing fields', async () => {
    aiService.callModelForJson.mockResolvedValue({ jobTitle: 'Dev', companyName: '', jobDescription: 'desc' });

    const result = await extractFromMedia({ mimeType: 'image/png', base64Data: 'ZmFrZQ==' });

    expect(aiService.callModelForJson).toHaveBeenCalledWith(
      expect.stringMatching(/attached image or PDF/),
      expect.objectContaining({ media: { mimeType: 'image/png', base64Data: 'ZmFrZQ==' }, maxTokens: expect.any(Number) })
    );
    expect(result).toEqual({ jobTitle: 'Dev', companyName: '', jobDescription: 'desc', jobUrl: '', hrEmail: '' });
  });
});
