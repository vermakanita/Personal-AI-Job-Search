/**
 * Extracts plain text from an uploaded PDF or DOCX resume, so AI tailoring
 * has the candidate's real resume content to work from instead of only the
 * handful of flat fields on Profile. Returns '' (never throws past the
 * caller) for an unsupported type - the upload itself should not fail just
 * because extraction did.
 */
async function extractText(buffer, mimeType) {
  if (mimeType === 'application/pdf') {
    // Parse a copy: pdfjs may take ownership of the memory it is given.
    const { PDFParse } = require('pdf-parse');
    const parser = new PDFParse({ data: Buffer.from(buffer) });
    try {
      const result = await parser.getText();
      return (result.text || '').trim();
    } finally {
      await parser.destroy();
    }
  }

  if (mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    const mammoth = require('mammoth');
    const result = await mammoth.extractRawText({ buffer });
    return (result.value || '').trim();
  }

  return '';
}

module.exports = { extractText };
