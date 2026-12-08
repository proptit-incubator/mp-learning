import type { NotificationItem, NotificationMessage } from './types';

type Fallbacks = { someone: string; aCourse: string; anItem: string };

/** Where a notification leads in the dashboard. */
export function notificationHref(
  item: Pick<NotificationItem, 'type' | 'courseId' | 'subjectId' | 'data'>
): string | null {
  if (item.type === 'PATH_ASSIGNED') return item.subjectId ? `/lms/onboarding-paths/${item.subjectId}` : null;
  if (!item.courseId) return null;

  const course = `/courses/${item.courseId}`;
  switch (item.type) {
    case 'EXERCISE_PUBLISHED':
    case 'SUBMISSION_GRADED':
      return item.subjectId ? `${course}/exercises/${item.subjectId}` : course;
    case 'SUBMISSION_RECEIVED':
      return `${course}/submissions`;
    case 'COURSE_COMPLETED':
      return item.data.certificate === false ? course : `${course}/certificates`;
    case 'NEWSFEED_POST':
    case 'NEWSFEED_COMMENT':
      return item.subjectId ? `${course}?feedId=${item.subjectId}` : course;
    case 'LIVE_SESSION_REMINDER':
    case 'LIVE_SESSION_UPDATED':
      return item.subjectId ? `${course}/lessons/${item.subjectId}` : course;
    default:
      return course;
  }
}

function messageKey(item: NotificationItem): string {
  const base = `notification_center.messages.${item.type}`;
  switch (item.type) {
    case 'COURSE_ASSIGNED':
      return item.data.dueDate ? `${base}_due` : base;
    case 'ASSIGNMENT_DUE': {
      const days = item.data.daysUntilDue ?? 0;
      if (days < 0) return `${base}_overdue`;

      return days === 0 ? `${base}_today` : `${base}_before`;
    }
    case 'SUBMISSION_GRADED':
      return item.data.score ? base : `${base}_plain`;
    case 'COURSE_COMPLETED':
      return item.data.certificate === false ? `${base}_plain` : base;
    default:
      return base;
  }
}

function eventDate(item: NotificationItem): string | null {
  if (item.type === 'LIVE_SESSION_REMINDER' || item.type === 'LIVE_SESSION_UPDATED') return item.data.lessonAt ?? null;

  return item.data.dueDate ?? null;
}

/** The translation key and values that describe a notification, with fallbacks for anything since deleted. */
export function notificationMessage(item: NotificationItem, locale: string, fallbacks: Fallbacks): NotificationMessage {
  const when = eventDate(item);
  const withTime = item.type === 'LIVE_SESSION_REMINDER' || item.type === 'LIVE_SESSION_UPDATED';
  const date = when
    ? new Intl.DateTimeFormat(
        locale,
        withTime ? { dateStyle: 'medium', timeStyle: 'short' } : { dateStyle: 'medium' }
      ).format(new Date(when))
    : '';

  return {
    key: messageKey(item),
    params: {
      course: item.courseTitle ?? fallbacks.aCourse,
      subject: item.subjectTitle?.trim() || fallbacks.anItem,
      actor: item.actorName ?? fallbacks.someone,
      days: item.data.daysUntilDue ?? 0,
      score: item.data.score ?? '',
      date
    }
  };
}
