jest.mock('../src/utils/resumeTextExtractor', () => ({ extractText: jest.fn().mockResolvedValue('text') }));

const fs = require('fs');
const path = require('path');
const { newAgent, registerAndLogin } = require('./helpers');
const Resume = require('../src/models/Resume');
const ResumeFile = require('../src/models/ResumeFile');
const Profile = require('../src/models/Profile');
const { createResumeWithFile } = require('../src/services/resumeStorageService');

const binary = (res, cb) => {
  const chunks = [];
  res.on('data', (c) => chunks.push(c));
  res.on('end', () => cb(null, Buffer.concat(chunks)));
};

describe('Resume file storage', () => {
  let agent;
  let owner;

  beforeEach(async () => {
    agent = newAgent();
    await registerAndLogin(agent);
    const profile = await Profile.findOne();
    owner = { userId: profile.userId, profileId: profile._id };
  });

  it('stores an upload in MongoDB and downloads the identical bytes', async () => {
    const content = Buffer.from([0x25, 0x50, 0x44, 0x46, 0x00, 0xff, 0x80, 0x0a]);
    const up = await agent.post('/api/resumes').attach('file', content, { filename: 'my cv.pdf', contentType: 'application/pdf' });
    expect(up.status).toBe(201);
    expect(up.body.data.fileSizeBytes).toBe(content.length);

    const down = await agent.get(`/api/resumes/${up.body.data._id}/file`).buffer(true).parse(binary);
    expect(down.status).toBe(200);
    expect(down.headers['content-type']).toMatch('application/pdf');
    expect(down.headers['content-disposition']).toContain('my cv.pdf');
    expect(down.body.equals(content)).toBe(true);
    expect((await newAgent().get(`/api/resumes/${up.body.data._id}/file`)).status).toBe(401);
  });

  it('still serves files saved on disk before the move, but nothing outside UPLOAD_DIR', async () => {
    const dir = path.join(process.env.UPLOAD_DIR, 'resumes');
    const file = path.join(dir, `legacy-${Date.now()}.pdf`);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(file, 'legacy');
    const base = { ...owner, name: 'old', originalFileName: 'old.pdf', fileType: 'application/pdf', fileSizeBytes: 6 };
    try {
      const ok = await Resume.create({ ...base, secureFileReference: `resumes/${path.basename(file)}` });
      const res = await agent.get(`/api/resumes/${ok._id}/file`).buffer(true).parse(binary);
      expect(res.body.toString()).toBe('legacy');
    } finally {
      fs.unlinkSync(file);
    }
    const bad = await Resume.create({ ...base, secureFileReference: '../setup.js' });
    expect((await agent.get(`/api/resumes/${bad._id}/file`)).status).toBe(404);
  });

  it('leaves no orphaned file if the resume record is invalid', async () => {
    await expect(createResumeWithFile({ ...owner }, Buffer.from('x'))).rejects.toThrow();
    expect(await ResumeFile.countDocuments()).toBe(0);
  });
});
