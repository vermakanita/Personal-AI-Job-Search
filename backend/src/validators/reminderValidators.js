const { z } = require('zod');
const { objectId } = require('./common');
const { REMINDER_RELATED_TYPE, REMINDER_PRIORITY, REMINDER_STATUS, NOTIFICATION_TYPE } = require('../utils/constants');

const createReminderSchema = z.object({
  relatedType: z.enum(REMINDER_RELATED_TYPE).optional().default('custom'),
  relatedId: objectId.optional().nullable(),
  title: z.string().trim().min(1),
  description: z.string().trim().optional().default(''),
  reminderAt: z.coerce.date(),
  timezone: z.string().optional().default('Asia/Kolkata'),
  priority: z.enum(REMINDER_PRIORITY).optional().default('medium'),
  notificationType: z.enum(NOTIFICATION_TYPE).optional().default('in_app'),
});

const updateReminderSchema = z.object({
  title: z.string().trim().min(1).optional(),
  description: z.string().trim().optional(),
  reminderAt: z.coerce.date().optional(),
  priority: z.enum(REMINDER_PRIORITY).optional(),
  notificationType: z.enum(NOTIFICATION_TYPE).optional(),
});

const updateReminderStatusSchema = z.object({
  status: z.enum(REMINDER_STATUS),
  snoozeUntil: z.coerce.date().optional().nullable(),
});

module.exports = { createReminderSchema, updateReminderSchema, updateReminderStatusSchema };
