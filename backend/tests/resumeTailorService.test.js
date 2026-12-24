jest.mock('../src/services/aiService');

const aiService = require('../src/services/aiService');
const resumeTailorService = require('../src/services/resumeTailorService');

describe('Resume tailoring - never invents content', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('throws instead of fabricating a resume when AI is not configured', async () => {
    aiService.assertConfigured.mockImplementation((msg) => {
      throw new Error(msg);
    });

    await expect(
      resumeTailorService.tailorResume({ resumeText: 'Real resume text', profile: {}, jobTitle: 'Dev', companyName: 'Co', jobDescription: 'desc' })
    ).rejects.toThrow(/AI_PROVIDER/);
    expect(aiService.callModel).not.toHaveBeenCalled();
  });

  it('throws instead of tailoring a resume that has no extracted text', async () => {
    aiService.assertConfigured.mockImplementation(() => {});

    await expect(
      resumeTailorService.tailorResume({ resumeText: '', profile: {}, jobTitle: 'Dev', companyName: 'Co', jobDescription: 'desc' })
    ).rejects.toThrow(/no extracted text/i);
    expect(aiService.callModel).not.toHaveBeenCalled();
  });

  it('only puts the real resume text and job facts in the prompt, and instructs the model never to invent content', async () => {
    aiService.assertConfigured.mockImplementation(() => {});
    aiService.callModel.mockResolvedValue('{"name":"Real Name","contact":"real@example.com","summary":"Real summary","skills":["Node.js"],"experience":[],"education":[]}');
    aiService.parseJsonResponse.mockImplementation((text) => JSON.parse(text));

    const result = await resumeTailorService.tailorResume({
      resumeText: 'REAL-RESUME-MARKER: Node.js developer with 3 years experience.',
      profile: { name: 'Real Name', skills: ['Node.js'] },
      jobTitle: 'Backend Developer',
      companyName: 'RealCo',
      jobDescription: 'Looking for a Node.js developer.',
    });

    expect(aiService.callModel).toHaveBeenCalledTimes(1);
    const [prompt] = aiService.callModel.mock.calls[0];
    expect(prompt).toContain('REAL-RESUME-MARKER');
    expect(prompt).toMatch(/never invent/i);
    expect(prompt).toContain('RealCo');

    expect(result).toEqual({
      name: 'Real Name',
      contact: 'real@example.com',
      summary: 'Real summary',
      skills: ['Node.js'],
      experience: [],
      education: [],
    });
  });

  it('defaults missing sections to empty rather than inventing them, if the model omits a field', async () => {
    aiService.assertConfigured.mockImplementation(() => {});
    aiService.callModel.mockResolvedValue('{"summary":"Only a summary"}');
    aiService.parseJsonResponse.mockImplementation((text) => JSON.parse(text));

    const result = await resumeTailorService.tailorResume({
      resumeText: 'Some real resume text',
      profile: { name: 'Fallback Name' },
      jobTitle: 'Dev',
      companyName: 'Co',
      jobDescription: 'desc',
    });

    expect(result.name).toBe('Fallback Name'); // falls back to the real profile name, not a model-invented one
    expect(result.skills).toEqual([]);
    expect(result.experience).toEqual([]);
    expect(result.education).toEqual([]);
  });
});
