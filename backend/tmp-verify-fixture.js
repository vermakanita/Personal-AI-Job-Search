const { extractText } = require('./src/utils/resumeTextExtractor');
async function main() {
  const text = await extractText('./tests/fixtures/sample-resume.pdf', 'application/pdf');
  console.log(JSON.stringify(text));
}
main().catch(e => { console.error(e); process.exit(1); });
