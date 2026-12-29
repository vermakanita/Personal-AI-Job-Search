const { z } = require('zod');
const { objectId } = require('./common');

// jobTitle/companyName are deliberately NOT required: real pasted job posts (a freelance gig, an
// informal WhatsApp-forwarded message, etc.) often genuinely don't name a company or a formal title.
// We build the best application/message we can with whatever's actually there (see
// quickApplyController's 'Unknown role'/'Unknown company' fallback) rather than blocking on it.
// hrEmail and jobDescription stay required - there's no one to send to, and nothing to tailor
// against, without them.
const submitQuickApplySchema = z.object({
  jobTitle: z.string().trim().optional().default(''),
  companyName: z.string().trim().optional().default(''),
  jobDescription: z.string().trim().min(1, 'Paste the job post/requirement text'),
  jobUrl: z.string().trim().optional().default(''),
  hrEmail: z.string().trim().email('Enter a valid HR email address'),
  resumeId: objectId.optional(),
  force: z.boolean().optional().default(false),
});

const draftSocialMessagesSchema = z.object({
  jobTitle: z.string().trim().optional().default(''),
  companyName: z.string().trim().optional().default(''),
  jobDescription: z.string().trim().min(1, 'Paste the job post/requirement text'),
  recruiterName: z.string().trim().optional().default(''),
  resumeId: objectId.optional(),
});

module.exports = { submitQuickApplySchema, draftSocialMessagesSchema };
