const { z } = require('zod');
const { objectId } = require('./common');
const { INTERVIEW_TYPE, INTERVIEW_MODE, INTERVIEW_STATUS, INTERVIEW_OUTCOME, QUESTION_DIFFICULTY } = require('../utils/constants');

const createInterviewSchema = z.object({
  applicationId: objectId,
  round: z.number().int().min(1).optional().default(1),
  roundName: z.string().trim().optional().default(''),
  interviewType: z.enum(INTERVIEW_TYPE).optional().default('other'),
  interviewDate: z.coerce.date(),
  timezone: z.string().optional().default('Asia/Kolkata'),
  mode: z.enum(INTERVIEW_MODE).optional().default('online'),
  meetingLink: z.string().trim().optional().default(''),
  location: z.string().trim().optional().default(''),
  interviewerName: z.string().trim().optional().default(''),
  interviewerDesignation: z.string().trim().optional().default(''),
  status: z.enum(INTERVIEW_STATUS).optional().default('scheduled'),
  outcome: z.enum(INTERVIEW_OUTCOME).optional().default('pending'),
  feedback: z.string().trim().optional().default(''),
  nextRoundDate: z.coerce.date().optional().nullable(),
  notes: z.string().trim().optional().default(''),
});

const updateInterviewSchema = createInterviewSchema.partial().omit({ applicationId: true });

const createQuestionSchema = z.object({
  question: z.string().trim().min(1),
  category: z.string().trim().optional().default(''),
  originalAnswer: z.string().trim().optional().default(''),
  difficulty: z.enum(QUESTION_DIFFICULTY).optional().default('medium'),
  interviewerFeedback: z.string().trim().optional().default(''),
});

const updateQuestionSchema = z.object({
  question: z.string().trim().min(1).optional(),
  category: z.string().trim().optional(),
  originalAnswer: z.string().trim().optional(),
  improvedAnswer: z.string().trim().optional(),
  difficulty: z.enum(QUESTION_DIFFICULTY).optional(),
  evaluation: z.string().trim().optional(),
  interviewerFeedback: z.string().trim().optional(),
  learningNotes: z.string().trim().optional(),
});

module.exports = { createInterviewSchema, updateInterviewSchema, createQuestionSchema, updateQuestionSchema };
