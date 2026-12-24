const { z } = require('zod');
const { objectId } = require('./common');
const { VERIFICATION_STATUS } = require('../utils/constants');

const createRecruiterSchema = z.object({
  companyId: objectId,
  name: z.string().trim().min(1),
  designation: z.string().trim().optional().default(''),
  email: z.string().trim().optional().default(''),
  phone: z.string().trim().optional().default(''),
  linkedinProfile: z.string().trim().optional().default(''),
  sourceUrl: z.string().trim().optional().default(''),
  verificationStatus: z.enum(VERIFICATION_STATUS).optional().default('unverified'),
  notes: z.string().trim().optional().default(''),
});

const updateRecruiterSchema = createRecruiterSchema.partial().extend({
  lastContactedDate: z.coerce.date().optional(),
});

module.exports = { createRecruiterSchema, updateRecruiterSchema };
