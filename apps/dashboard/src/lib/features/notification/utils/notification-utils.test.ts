import { describe, expect, it } from 'vitest';

import { notificationHref, notificationMessage } from './notification-utils';
import type { NotificationItem } from './types';

const FALLBACKS = { someone: 'A colleague', aCourse: 'a course', anItem: 'an item' };

function makeItem(overrides: Partial<NotificationItem>): NotificationItem {
  return {
    id: 'n-1',
    type: 'COURSE_ASSIGNED',
    courseId: 'course-1',
    courseTitle: 'An toàn thông tin',
    actorName: null,
    actorAvatarUrl: null,
    subjectId: null,
    subjectTitle: null,
    data: {},
    readAt: null,
    createdAt: '2026-12-08T03:00:00.000Z',
    ...overrides
  } as NotificationItem;
}

describe('notificationHref', () => {
  it('opens the exercise of a graded submission', () => {
    expect(notificationHref(makeItem({ type: 'SUBMISSION_GRADED', subjectId: 'ex-1' }))).toBe(
      '/courses/course-1/exercises/ex-1'
    );
  });

  it('opens the newsfeed post a comment belongs to', () => {
    expect(notificationHref(makeItem({ type: 'NEWSFEED_COMMENT', subjectId: 'feed-1' }))).toBe(
      '/courses/course-1?feedId=feed-1'
    );
  });

  it('opens the learner path for a path assignment and nothing when the path is gone', () => {
    expect(notificationHref(makeItem({ type: 'PATH_ASSIGNED', courseId: null, subjectId: 'path-1' }))).toBe(
      '/lms/onboarding-paths/path-1'
    );
    expect(notificationHref(makeItem({ type: 'PATH_ASSIGNED', courseId: null, subjectId: null }))).toBeNull();
  });

  it('falls back to the course when the subject was deleted', () => {
    expect(notificationHref(makeItem({ type: 'LIVE_SESSION_REMINDER', subjectId: null }))).toBe('/courses/course-1');
  });
});

describe('notificationMessage', () => {
  it('picks the due-date variant of an assignment only when a due date was set', () => {
    expect(notificationMessage(makeItem({}), 'en', FALLBACKS).key).toBe('notification_center.messages.COURSE_ASSIGNED');
    const withDue = notificationMessage(makeItem({ data: { dueDate: '2026-12-20T16:59:00.000Z' } }), 'en', FALLBACKS);
    expect(withDue.key).toBe('notification_center.messages.COURSE_ASSIGNED_due');
    expect(withDue.params.date).toBe('Dec 20, 2026');
  });

  it('tells overdue, due today and due soon apart', () => {
    const keyFor = (daysUntilDue: number) =>
      notificationMessage(makeItem({ type: 'ASSIGNMENT_DUE', data: { daysUntilDue } }), 'en', FALLBACKS).key;

    expect(keyFor(-3)).toBe('notification_center.messages.ASSIGNMENT_DUE_overdue');
    expect(keyFor(0)).toBe('notification_center.messages.ASSIGNMENT_DUE_today');
    expect(keyFor(7)).toBe('notification_center.messages.ASSIGNMENT_DUE_before');
  });

  it('mentions the certificate of a completed course only when it can be downloaded', () => {
    const keyFor = (data: NotificationItem['data']) =>
      notificationMessage(makeItem({ type: 'COURSE_COMPLETED', data }), 'en', FALLBACKS).key;

    expect(keyFor({ certificate: true })).toBe('notification_center.messages.COURSE_COMPLETED');
    expect(keyFor({})).toBe('notification_center.messages.COURSE_COMPLETED');
    expect(keyFor({ certificate: false })).toBe('notification_center.messages.COURSE_COMPLETED_plain');
    expect(notificationHref(makeItem({ type: 'COURSE_COMPLETED', data: { certificate: false } }))).toBe(
      '/courses/course-1'
    );
  });

  it('uses fallbacks for a deleted course, subject and actor', () => {
    const message = notificationMessage(
      makeItem({ type: 'SUBMISSION_RECEIVED', courseTitle: null, subjectTitle: '  ', actorName: null }),
      'en',
      FALLBACKS
    );

    expect(message.params).toMatchObject({ course: 'a course', subject: 'an item', actor: 'A colleague' });
  });
});
