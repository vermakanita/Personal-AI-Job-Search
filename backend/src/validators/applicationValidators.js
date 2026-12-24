const { z } = require('zod');
const { objectId } = require('./common');
const { APPLICATION_STATUS, APPLICATION_METHOD } = require('../utils/constants');

const createApplicationSchema = z.object({
  jobId: objectId,
  recruiterIds: z.array(objectId).optional().default([]),
  resumeId: objectId.optional().nullable(),
  applicationMethod: z.enum(APPLICATION_METHOD).optional().default('manual'),
  applicationUrl: z.string().trim().optional().default(''),
  appliedAt: z.coerce.date().optional().nullable(),
  status: z.enum(APPLICATION_STATUS).optional().default('Draft'),
  notes: z.string().trim().optional().default(''),
  evidence: z.string().trim().optional().default(''),
  force: z.boolean().optional().default(false), // explicitly create a new attempt despite an existing one
});

const updateApplicationSchema = z.object({
  recruiterIds: z.array(objectId).optional(),
  resumeId: objectId.optional().nullable(),
  applicationMethod: z.enum(APPLICATION_METHOD).optional(),
  applicationUrl: z.string().trim().optional(),
  appliedAt: z.coerce.date().optional().nullable(),
  notes: z.string().trim().optional(),
  evidence: z.string().trim().optional(),
  nextFollowUpAt: z.coerce.date().optional().nullable(),
  closedReason: z.string().trim().optional(),
});

const updateStatusSchema = z.object({
  status: z.enum(APPLICATION_STATUS),
  note: z.string().trim().optional().default(''),
});

const followUpSchema = z.object({
  outcome: z.enum(['sent', 'failed']),
  failureReason: z.string().trim().optional().default(''),
  emailLogId: objectId.optional().nullable(),
  nextFollowUpAt: z.coerce.date().optional().nullable(),
});

const pauseFollowUpsSchema = z.object({
  paused: z.boolean().optional().default(true),
  reason: z.string().trim().optional().default(''),
});

// Composes (optionally via AI) and actually sends one follow-up through
// Gmail (or records it manually if Gmail isn't connected), then applies the
// attempt against the 2-follow-up cap in a single call (PRD Phase 2 §8).
const sendFollowUpSchema = z.object({
  to: z.string().trim().min(1, 'Recipient address is required'),
  subject: z.string().trim().optional().default(''),
  body: z.string().optional().default(''),
  recruiterId: objectId.optional().nullable(),
  nextFollowUpAt: z.coerce.date().optional().nullable(),
});

module.exports = {
  createApplicationSchema,
  updateApplicationSchema,
  updateStatusSchema,
  followUpSchema,
  pauseFollowUpsSchema,
  sendFollowUpSchema,
};
