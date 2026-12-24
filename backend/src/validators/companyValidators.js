const { z } = require('zod');
const { VERIFICATION_STATUS } = require('../utils/constants');

const createCompanySchema = z.object({
  name: z.string().trim().min(1),
  website: z.string().trim().optional().default(''),
  careerPage: z.string().trim().optional().default(''),
  linkedinUrl: z.string().trim().optional().default(''),
  industry: z.string().trim().optional().default(''),
  location: z.string().trim().optional().default(''),
  companySize: z.string().trim().optional().default(''),
  notes: z.string().trim().optional().default(''),
  sourceUrl: z.string().trim().optional().default(''),
  verificationStatus: z.enum(VERIFICATION_STATUS).optional().default('unverified'),
  force: z.boolean().optional().default(false),
});

const updateCompanySchema = createCompanySchema.partial();

module.exports = { createCompanySchema, updateCompanySchema };
