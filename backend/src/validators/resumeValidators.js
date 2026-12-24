const { z } = require('zod');

const createResumeMetaSchema = z.object({
  name: z.string().trim().min(1),
  isPrimary: z.coerce.boolean().optional().default(false),
});

const updateResumeSchema = z.object({
  name: z.string().trim().min(1).optional(),
  isPrimary: z.boolean().optional(),
  skills: z.array(z.string().trim()).optional(),
});

module.exports = { createResumeMetaSchema, updateResumeSchema };
