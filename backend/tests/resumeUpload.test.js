// resumeTextExtractor itself (pdf-parse/mammoth) is already covered with its
// own mocked-library tests in tests/resumeTextExtractor.test.js. Here the
// extractor is mocked at the module boundary - this test is about whether
// resumeController.create actually calls it and persists what it returns,
// not about the PDF/DOCX parsing engines themselves.
jest.mock('../src/utils/resumeTextExtractor', () => ({
  extractText: jest.fn(),
}));

const { newAgent, registerAndLogin } = require('./helpers');
const { extractText } = require('../src/utils/resumeTextExtractor');

describe('Resume upload - extracts and stores text', () => {
  let agent;

  beforeEach(async () => {
    jest.clearAllMocks();
    agent = newAgent();
    await registerAndLogin(agent);
  });

  it('stores whatever the extractor returns as extractedText', async () => {
    extractText.mockResolvedValue('Real resume content: Node.js, MongoDB, 3 years experience.');

    const res = await agent
      .post('/api/resumes')
      .attach('file', Buffer.from('%PDF-1.4 fake content for upload test'), { filename: 'resume.pdf', contentType: 'application/pdf' });

    expect(res.status).toBe(201);
    expect(extractText).toHaveBeenCalledTimes(1);
    expect(res.body.data.extractedText).toBe('Real resume content: Node.js, MongoDB, 3 years experience.');
    expect(res.body.data.isPrimary).toBe(true); // first upload defaults to primary
  });

  it('still succeeds, with empty extractedText, if extraction itself fails - upload is never blocked by it', async () => {
    extractText.mockRejectedValue(new Error('corrupt PDF'));

    const res = await agent
      .post('/api/resumes')
      .attach('file', Buffer.from('%PDF-1.4 fake content'), { filename: 'resume.pdf', contentType: 'application/pdf' });

    expect(res.status).toBe(201);
    expect(res.body.data.extractedText).toBe('');
  });
});
