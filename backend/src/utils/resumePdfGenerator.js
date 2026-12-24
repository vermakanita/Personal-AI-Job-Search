/**
 * Renders a tailored-resume structure (see resumeTailorService) into a
 * simple, clean PDF. Returns a Buffer. pdfkit is required lazily, inside
 * this function, rather than at module load time: one of its transitive
 * dependencies (fontkit) ships an ESM-only build that Jest's CommonJS loader
 * cannot parse, even though plain Node loads it natively without issue. A
 * top-level require would make every test file that loads the Express app
 * crash at require-time, including ones with nothing to do with resumes.
 */
function generateResumePdf(tailored) {
  const PDFDocument = require('pdfkit');
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50 });
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(20).text(tailored.name || 'Resume', { align: 'center' });
    if (tailored.contact) {
      doc.moveDown(0.3);
      doc.fontSize(10).text(tailored.contact, { align: 'center' });
    }
    doc.moveDown();

    if (tailored.summary) {
      doc.fontSize(14).text('Summary', { underline: true });
      doc.moveDown(0.2);
      doc.fontSize(11).text(tailored.summary);
      doc.moveDown();
    }

    if (tailored.skills?.length) {
      doc.fontSize(14).text('Skills', { underline: true });
      doc.moveDown(0.2);
      doc.fontSize(11).text(tailored.skills.join(', '));
      doc.moveDown();
    }

    if (tailored.experience?.length) {
      doc.fontSize(14).text('Experience', { underline: true });
      doc.moveDown(0.2);
      for (const exp of tailored.experience) {
        const heading = [exp.title, exp.company].filter(Boolean).join(' - ');
        if (heading) doc.fontSize(12).text(heading);
        if (exp.duration) doc.fontSize(10).fillColor('#555').text(exp.duration).fillColor('#000');
        for (const bullet of exp.bullets || []) {
          doc.fontSize(11).text(`- ${bullet}`);
        }
        doc.moveDown(0.5);
      }
    }

    if (tailored.education?.length) {
      doc.fontSize(14).text('Education', { underline: true });
      doc.moveDown(0.2);
      for (const edu of tailored.education) {
        const line = [edu.degree, edu.institution, edu.year ? `(${edu.year})` : ''].filter(Boolean).join(', ');
        doc.fontSize(11).text(line);
      }
    }

    doc.end();
  });
}

module.exports = { generateResumePdf };
