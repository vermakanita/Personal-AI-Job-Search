const { z } = require('zod');

const updateProfileSchema = z.object({
  name: z.string().trim().min(1).optional(),
  email: z.string().trim().email().optional().or(z.literal('')),
  phone: z.string().trim().optional(),
  currentCompany: z.string().trim().optional(),
  currentDesignation: z.string().trim().optional(),
  location: z.string().trim().optional(),
  totalExperience: z.string().trim().optional(),
  skills: z.array(z.string().trim()).optional(),
  linkedinUrl: z.string().trim().optional().or(z.literal('')),
  githubUrl: z.string().trim().optional().or(z.literal('')),
  portfolioUrl: z.string().trim().optional().or(z.literal('')),
  targetRoles: z.array(z.string().trim()).optional(),
  preferredLocations: z.array(z.string().trim()).optional(),
  workModes: z.array(z.enum(['onsite', 'hybrid', 'remote'])).optional(),
  preferredExperienceRange: z
    .object({ minYears: z.number().min(0), maxYears: z.number().min(0) })
    .optional(),
  salaryPreference: z.string().trim().optional(),
  preferences: z
    .object({
      followUpDefaultDays: z.number().int().min(1).max(60).optional(),
      dailySummaryTimes: z.array(z.string()).optional(),
      timezone: z.string().optional(),
    })
    .partial()
    .optional(),
  automation: z
    .object({
      enabled: z.boolean().optional(),
      dailySendCap: z.number().int().min(1).max(100).optional(),
      matchScoreThreshold: z.number().int().min(0).max(100).optional(),
      searchSchedule: z.array(z.string()).optional(),
    })
    .partial()
    .optional(),
});

module.exports = { updateProfileSchema };
