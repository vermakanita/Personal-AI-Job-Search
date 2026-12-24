const hrEmailDiscoveryService = require('../src/services/hrEmailDiscoveryService');

describe('HR email discovery - never guesses, only extracts what is really there', () => {
  it('extracts a real email mentioned in the job description', async () => {
    const result = await hrEmailDiscoveryService.discoverHrEmail({ description: 'Great role! Send your resume to hiring@realcompany.com to apply.', company: {} });
    expect(result).toEqual({ email: 'hiring@realcompany.com', source: 'job_description' });
  });

  it('ignores generic job-board addresses so they are never misattributed as the recruiter', () => {
    const candidates = hrEmailDiscoveryService.extractCandidateEmails('Apply via noreply@indeed.com or see details at jobs.linkedin.com');
    expect(candidates).toHaveLength(0);
  });

  it('returns null (never a guess) when no email appears anywhere and no career page is on file', async () => {
    const result = await hrEmailDiscoveryService.discoverHrEmail({ description: 'Apply through our portal only.', company: {} });
    expect(result).toBeNull();
  });

  it('falls back to the company\'s own official career page when the description has no email', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      text: async () => '<html><body>Contact us: careers@officialsite.com</body></html>',
    });

    const result = await hrEmailDiscoveryService.discoverHrEmail({ description: 'Apply through our portal only.', company: { careerPage: 'https://officialsite.com/careers' } });
    expect(result).toEqual({ email: 'careers@officialsite.com', source: 'company_career_page' });

    delete global.fetch;
  });
});
