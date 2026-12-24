const { z } = require('zod');
const { objectId } = require('./common');

const submitQuickApplySchema = z.object({
  jobTitle: z.string().trim().min(1, 'Job title is required'),
  companyName: z.string().trim().min(1, 'Company name is required'),
  jobDescription: z.string().trim().min(1, 'Paste the job post/requirement text'),
  jobUrl: z.string().trim().optional().default(''),
  hrEmail: z.string().trim().email('Enter a valid HR email address'),
  resumeId: objectId.optional(),
  force: z.boolean().optional().default(false),
});

module.exports = { submitQuickApplySchema };
