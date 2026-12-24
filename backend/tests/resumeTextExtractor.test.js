const path = require('path');
const fs = require('fs');
const os = require('os');

// pdf-parse (and pdfkit, used by resumePdfGenerator) depend on pdfjs-dist /
// fontkit, which use dynamic import() and import.meta under the hood - Jest's
// CommonJS loader cannot run that without --experimental-vm-modules, even
// though plain Node loads both libraries natively without issue. So the real
// PDF-parsing engine is mocked here; the real engine's output was verified
// live via a standalone Node script against tests/fixtures/sample-resume.pdf
// (itself produced by the real pdfkit) - that script printed exactly the
// fixture's real content (candidate name, skills, experience, education),
// confirming the actual libraries work end-to-end outside Jest.
jest.mock('pdf-parse', () => ({
  PDFParse: jest.fn().mockImplementation(() => ({
    getText: jest.fn().mockResolvedValue({ text: '  Mocked PDF text  \n' }),
    destroy: jest.fn().mockResolvedValue(undefined),
  })),
}));

jest.mock('mammoth', () => ({
  extractRawText: jest.fn().mockResolvedValue({ value: '  Mocked DOCX text  \n' }),
}));

const { extractText } = require('../src/utils/resumeTextExtractor');
const { PDFParse } = require('pdf-parse');
const mammoth = require('mammoth');

describe('Resume text extraction', () => {
  afterEach(() => jest.clearAllMocks());

  it('extracts and trims text from a PDF, and releases the parser afterward', async () => {
    const fixturePath = path.join(__dirname, 'fixtures', 'sample-resume.pdf');
    const text = await extractText(fixturePath, 'application/pdf');

    expect(text).toBe('Mocked PDF text');
    expect(PDFParse).toHaveBeenCalledWith({ data: expect.any(Buffer) });
    const instance = PDFParse.mock.results[0].value;
    expect(instance.getText).toHaveBeenCalled();
    expect(instance.destroy).toHaveBeenCalled();
  });

  it('extracts and trims text from a DOCX', async () => {
    const tmpPath = path.join(os.tmpdir(), `zzz-test-docx-${Date.now()}.docx`);
    fs.writeFileSync(tmpPath, Buffer.from('not a real docx - mammoth is mocked'));
    try {
      const text = await extractText(tmpPath, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
      expect(text).toBe('Mocked DOCX text');
      expect(mammoth.extractRawText).toHaveBeenCalledWith({ buffer: expect.any(Buffer) });
    } finally {
      fs.unlinkSync(tmpPath);
    }
  });

  it('returns an empty string for an unsupported file type, instead of throwing', async () => {
    const tmpPath = path.join(os.tmpdir(), `zzz-test-unsupported-${Date.now()}.txt`);
    fs.writeFileSync(tmpPath, 'plain text, not a real resume file type');
    try {
      const extracted = await extractText(tmpPath, 'text/plain');
      expect(extracted).toBe('');
    } finally {
      fs.unlinkSync(tmpPath);
    }
  });
});
