process.env.AI_PROVIDER = 'anthropic';
process.env.AI_API_KEY = 'test-ai-key';

afterAll(() => {
  delete process.env.AI_PROVIDER;
  delete process.env.AI_API_KEY;
});

// Proves quickApplyController's /extract wiring (gates, file vs. text dispatch,
// "found nothing" rejection) - the real extraction prompt/parsing is covered by
// jobPostingExtractorService.test.js, and the real libraries live outside Jest
// the same way pdfkit/pdf-parse do elsewhere in this suite.
jest.mock('../src/services/jobPostingExtractorService', () => ({
  extractFromText: jest.fn(),
  extractFromMedia: jest.fn(),
}));

const { newAgent, registerAndLogin } = require('./helpers');
const jobPostingExtractorService = require('../src/services/jobPostingExtractorService');

describe('POST /api/quick-apply/extract', () => {
  let agent;

  beforeEach(async () => {
    agent = newAgent();
    await registerAndLogin(agent);
    jest.clearAllMocks();
  });

  it('400s when neither pasted text nor a file is given', async () => {
    const res = await agent.post('/api/quick-apply/extract').send({});

    expect(res.status).toBe(400);
    expect(jobPostingExtractorService.extractFromText).not.toHaveBeenCalled();
    expect(jobPostingExtractorService.extractFromMedia).not.toHaveBeenCalled();
  });

  it('extracts from pasted text and returns the fields as-is, including a genuinely empty hrEmail', async () => {
    jobPostingExtractorService.extractFromText.mockResolvedValue({
      jobTitle: 'Backend Developer',
      companyName: 'Acme',
      jobDescription: 'Build APIs.',
      jobUrl: '',
      hrEmail: '',
    });

    const res = await agent.post('/api/quick-apply/extract').send({ postText: 'Acme is hiring a Backend Developer. Build APIs.' });

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ jobTitle: 'Backend Developer', companyName: 'Acme', jobDescription: 'Build APIs.', jobUrl: '', hrEmail: '' });
    expect(jobPostingExtractorService.extractFromText).toHaveBeenCalledWith('Acme is hiring a Backend Developer. Build APIs.');
    expect(jobPostingExtractorService.extractFromMedia).not.toHaveBeenCalled();
  });

  it('extracts from an uploaded image, forwarding the real mimetype and base64 bytes', async () => {
    jobPostingExtractorService.extractFromMedia.mockResolvedValue({
      jobTitle: 'Dev',
      companyName: 'Acme',
      jobDescription: 'desc',
      jobUrl: '',
      hrEmail: 'hr@acme.com',
    });

    const fakePng = Buffer.from('fake-png-bytes');
    const res = await agent.post('/api/quick-apply/extract').attach('file', fakePng, { filename: 'post.png', contentType: 'image/png' });

    expect(res.status).toBe(200);
    expect(res.body.data.hrEmail).toBe('hr@acme.com');
    expect(jobPostingExtractorService.extractFromMedia).toHaveBeenCalledWith({ mimeType: 'image/png', base64Data: fakePng.toString('base64') });
    expect(jobPostingExtractorService.extractFromText).not.toHaveBeenCalled();
  });

  it('rejects a disallowed file type before ever calling AI', async () => {
    const res = await agent.post('/api/quick-apply/extract').attach('file', Buffer.from('not allowed'), { filename: 'post.exe', contentType: 'application/x-msdownload' });

    expect(res.status).toBe(400);
    expect(jobPostingExtractorService.extractFromMedia).not.toHaveBeenCalled();
  });

  it("400s when AI could not find a job posting in the content at all (never fabricates one)", async () => {
    jobPostingExtractorService.extractFromText.mockResolvedValue({ jobTitle: '', companyName: '', jobDescription: '', jobUrl: '', hrEmail: '' });

    const res = await agent.post('/api/quick-apply/extract').send({ postText: 'random unrelated text' });

    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/Couldn't find a job posting/);
  });
});
