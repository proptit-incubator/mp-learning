import * as z from 'zod';

export const NOTIFICATION_TYPES = [
  'COURSE_ASSIGNED',
  'ASSIGNMENT_DUE',
  'RECERTIFICATION_DUE',
  'EXERCISE_PUBLISHED',
  'SUBMISSION_GRADED',
  'SUBMISSION_RECEIVED',
  'COURSE_COMPLETED',
  'NEWSFEED_POST',
  'NEWSFEED_COMMENT',
  'LIVE_SESSION_REMINDER',
  'LIVE_SESSION_UPDATED',
  'PATH_ASSIGNED'
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

/** Values a notification needs that no other row holds: dates, counts and scores at the time of the event. */
export type NotificationData = {
  dueDate?: string | null;
  daysUntilDue?: number;
  lessonAt?: string;
  score?: string;
  /** COURSE_COMPLETED only: whether the course lets learners download a certificate. */
  certificate?: boolean;
};

export const NOTIFICATION_PAGE_MAX = 50;

export const ZNotificationListQuery = z.object({
  before: z.iso.datetime({ offset: true }).optional(),
  limit: z.coerce.number().int().min(1).max(NOTIFICATION_PAGE_MAX).default(20)
});
export type TNotificationListQuery = z.infer<typeof ZNotificationListQuery>;

export const ZNotificationMarkRead = z.object({
  ids: z.array(z.uuid()).min(1).max(100).optional()
});
export type TNotificationMarkRead = z.infer<typeof ZNotificationMarkRead>;
