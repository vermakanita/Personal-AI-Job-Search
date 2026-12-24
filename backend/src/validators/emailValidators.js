const { z } = require('zod');
const { objectId } = require('./common');
const { EMAIL_TYPE } = require('../utils/constants');

// Phase 1 records email history manually (no Gmail send yet - PRD Phase 2).
const draftSchema = z.object({
  applicationId: objectId,
  recruiterId: objectId.optional().nullable(),
  to: z.string().trim().optional().default(''),
  cc: z.array(z.string().trim()).optional().default([]),
  subject: z.string().trim().optional().default(''),
  body: z.string().optional().default(''),
  emailType: z.enum(EMAIL_TYPE).optional().default('application'),
});

const sendSchema = z.object({
  applicationId: objectId,
  emailLogId: objectId.optional().nullable(), // finalize an existing draft instead of creating new
  recruiterId: objectId.optional().nullable(),
  from: z.string().trim().optional().default(''),
  to: z.string().trim().min(1, 'Recipient address is required'),
  cc: z.array(z.string().trim()).optional().default([]),
  subject: z.string().trim().optional().default(''),
  body: z.string().optional().default(''),
  emailType: z.enum(EMAIL_TYPE).optional().default('application'),
  force: z.boolean().optional().default(false),
});

const receivedSchema = z.object({
  applicationId: objectId,
  recruiterId: objectId.optional().nullable(),
  from: z.string().trim().optional().default(''),
  to: z.string().trim().optional().default(''),
  subject: z.string().trim().optional().default(''),
  body: z.string().optional().default(''),
  emailType: z.enum(EMAIL_TYPE).optional().default('reply'),
  receivedAt: z.coerce.date().optional().nullable(),
});

const markFailedSchema = z.object({
  failureReason: z.string().trim().min(1),
});

const aiDraftSchema = z.object({
  applicationId: objectId,
  kind: z.enum(['application', 'follow_up_1', 'follow_up_2', 'interview_confirmation', 'reply', 'other']).optional().default('application'),
});

const linkEmailSchema = z.object({
  applicationId: objectId,
});

module.exports = { draftSchema, sendSchema, receivedSchema, markFailedSchema, aiDraftSchema, linkEmailSchema };
