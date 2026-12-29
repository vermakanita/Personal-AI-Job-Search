const path = require('path');
const fs = require('fs');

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
    const text = await extractText(fs.readFileSync(fixturePath), 'application/pdf');

    expect(text).toBe('Mocked PDF text');
    expect(PDFParse).toHaveBeenCalledWith({ data: expect.any(Buffer) });
    const instance = PDFParse.mock.results[0].value;
    expect(instance.getText).toHaveBeenCalled();
    expect(instance.destroy).toHaveBeenCalled();
  });

  it('extracts and trims text from a DOCX', async () => {
    const buffer = Buffer.from('not a real docx - mammoth is mocked');
    const text = await extractText(buffer, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    expect(text).toBe('Mocked DOCX text');
    expect(mammoth.extractRawText).toHaveBeenCalledWith({ buffer: expect.any(Buffer) });
  });

  it('returns an empty string for an unsupported file type, instead of throwing', async () => {
    expect(await extractText(Buffer.from('plain text'), 'text/plain')).toBe('');
  });
});
