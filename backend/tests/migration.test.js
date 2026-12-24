const fs = require('fs');
const path = require('path');
const os = require('os');
const { newAgent, registerAndLogin } = require('./helpers');
const { runImport } = require('../src/scripts/importHistorical');
const Application = require('../src/models/Application');
const Company = require('../src/models/Company');

function writeTempInput(records) {
  const filePath = path.join(os.tmpdir(), `historical-import-test-${Date.now()}-${Math.random().toString(16).slice(2)}.json`);
  fs.writeFileSync(filePath, JSON.stringify(records, null, 2));
  return filePath;
}

describe('Historical migration - preview, commit, idempotency', () => {
  let agent;
  const records = [
    {
      company: 'Bombay Softwares',
      role: 'SDE-1 Node.js',
      applicationUrl: 'https://bombaysoftwares.com/careers/sde1',
      applicationStatus: 'Rejected',
      appliedDate: '2025-11-24',
      followUpsUsed: 0,
      notes: 'Applied 24 Nov; rejected 26 Nov.',
      evidence: 'Kanita_Application_Log.md',
    },
    {
      company: 'Unmappable Co',
      role: 'Mystery Role',
      applicationStatus: 'Some weird status nobody recognizes',
      notes: 'Should be flagged, not guessed.',
    },
  ];

  beforeEach(async () => {
    agent = newAgent();
    await registerAndLogin(agent); // ensures a user+profile exists for the script to attach records to
  });

  it('previews without writing anything to the database', async () => {
    const inputPath = writeTempInput(records);
    const summary = await runImport({ inputPath, commit: false, writeReportFile: false });

    expect(summary.counts.imported).toBe(1);
    expect(summary.counts.needsReview).toBe(1);

    const count = await Application.countDocuments();
    expect(count).toBe(0); // preview mode must not write
  });

  it('commits once, creating the expected records', async () => {
    const inputPath = writeTempInput(records);
    const summary = await runImport({ inputPath, commit: true, writeReportFile: false });

    expect(summary.counts.imported).toBe(1);
    const apps = await Application.find();
    expect(apps).toHaveLength(1);
    expect(apps[0].status).toBe('Rejected');
    expect(apps[0].importedFrom).toBeTruthy();

    const company = await Company.findOne({ _id: apps[0].companyId });
    expect(company.name).toBe('Bombay Softwares');
  });

  it('is idempotent: importing the same file twice does not duplicate records', async () => {
    const inputPath = writeTempInput(records);
    await runImport({ inputPath, commit: true, writeReportFile: false });
    const secondRun = await runImport({ inputPath, commit: true, writeReportFile: false });

    expect(secondRun.counts.imported).toBe(0);
    expect(secondRun.counts.duplicate).toBe(1);

    const apps = await Application.find();
    expect(apps).toHaveLength(1); // still just one, not two
  });

  it('never resets an existing follow-up count on re-import, even when the record is otherwise updated', async () => {
    const inputPath = writeTempInput(records);
    await runImport({ inputPath, commit: true, writeReportFile: false });

    const app = await Application.findOne({ status: 'Rejected' });
    app.followUpCount = 2;
    await app.save();

    // Re-import with an updated note (same sourceRef) and followUpsUsed: 0 -
    // this forces the "updated" path (not "duplicate") to actually run.
    const updatedRecords = records.map((r) =>
      r.company === 'Bombay Softwares' ? { ...r, notes: 'Updated note after double-checking Gmail.' } : r
    );
    const secondInputPath = writeTempInput(updatedRecords);
    const secondRun = await runImport({ inputPath: secondInputPath, commit: true, writeReportFile: false });
    expect(secondRun.counts.updated).toBe(1);

    const reloaded = await Application.findById(app._id);
    expect(reloaded.followUpCount).toBe(2); // never decreased back to 0
    expect(reloaded.notes).toBe('Updated note after double-checking Gmail.');
  });
});
