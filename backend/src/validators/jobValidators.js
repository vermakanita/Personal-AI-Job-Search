const { z } = require('zod');
const { objectId } = require('./common');
const { JOB_STATUS, JOB_STATE, WORK_MODE, JOB_SOURCE } = require('../utils/constants');

const createJobSchema = z.object({
  companyId: objectId.optional(),
  companyName: z.string().trim().optional(), // convenience: create/find company by name
  title: z.string().trim().min(1),
  description: z.string().trim().optional().default(''),
  requiredExperienceMin: z.number().nullable().optional(),
  requiredExperienceMax: z.number().nullable().optional(),
  requiredSkills: z.array(z.string().trim()).optional().default([]),
  location: z.string().trim().optional().default(''),
  workMode: z.enum(WORK_MODE).optional().default('unknown'),
  salaryMin: z.number().nullable().optional(),
  salaryMax: z.number().nullable().optional(),
  jobUrl: z.string().trim().optional().default(''),
  source: z.enum(JOB_SOURCE).optional().default('manual_link'),
  sourceJobId: z.string().trim().optional().default(''),
  jobStatus: z.enum(JOB_STATUS).optional().default('unknown'),
  jobState: z.enum(JOB_STATE).optional().default('discovered'),
  matchScore: z.number().min(0).max(100).nullable().optional(),
  matchExplanation: z.string().trim().optional().default(''),
  matchingSkills: z.array(z.string().trim()).optional().default([]),
  missingSkills: z.array(z.string().trim()).optional().default([]),
  applicationMethodHint: z.string().trim().optional().default(''),
  automationPermitted: z.boolean().optional().default(false),
  notes: z.string().trim().optional().default(''),
  force: z.boolean().optional().default(false),
}).refine((data) => data.companyId || data.companyName, {
  message: 'companyId or companyName is required',
  path: ['companyId'],
});

const updateJobSchema = z.object({
  companyId: objectId.optional(),
  title: z.string().trim().min(1).optional(),
  description: z.string().trim().optional(),
  requiredExperienceMin: z.number().nullable().optional(),
  requiredExperienceMax: z.number().nullable().optional(),
  requiredSkills: z.array(z.string().trim()).optional(),
  location: z.string().trim().optional(),
  workMode: z.enum(WORK_MODE).optional(),
  salaryMin: z.number().nullable().optional(),
  salaryMax: z.number().nullable().optional(),
  jobUrl: z.string().trim().optional(),
  source: z.enum(JOB_SOURCE).optional(),
  sourceJobId: z.string().trim().optional(),
  jobStatus: z.enum(JOB_STATUS).optional(),
  matchScore: z.number().min(0).max(100).nullable().optional(),
  matchExplanation: z.string().trim().optional(),
  matchingSkills: z.array(z.string().trim()).optional(),
  missingSkills: z.array(z.string().trim()).optional(),
  applicationMethodHint: z.string().trim().optional(),
  automationPermitted: z.boolean().optional(),
  notes: z.string().trim().optional(),
  lastVerifiedAt: z.coerce.date().optional(),
});

// A single PATCH /:id/status endpoint covers both the workflow state
// (saved/ignored/applied/not_relevant/archived) and the verification status
// (active/expired/unknown) - the PRD's "Save job / Mark expired / Mark not
// relevant" actions map to one or the other, so at least one must be given.
const updateJobStateSchema = z
  .object({
    jobState: z.enum(JOB_STATE).optional(),
    jobStatus: z.enum(JOB_STATUS).optional(),
  })
  .refine((data) => data.jobState || data.jobStatus, { message: 'jobState or jobStatus is required' });

module.exports = { createJobSchema, updateJobSchema, updateJobStateSchema };
