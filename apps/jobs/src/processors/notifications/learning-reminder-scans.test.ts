import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  assignmentRows: vi.fn(),
  pathRows: vi.fn(),
  expiredRows: vi.fn(),
  updateDueDate: vi.fn(),
  reopenCycle: vi.fn(),
  getOrganization: vi.fn(),
  shouldSend: vi.fn(),
  enqueue: vi.fn(),
  tx: {}
}));

vi.mock('@cio/db/drizzle', () => ({
  db: { transaction: (work: (tx: object) => unknown) => work(mocks.tx) }
}));
vi.mock('@cio/db/queries/course/enrollment', () => ({
  listAssignedEnrollmentsForReminder: mocks.assignmentRows,
  listEnrollmentsToReopen: mocks.expiredRows,
  updateEnrollmentDueDate: mocks.updateDueDate
}));
vi.mock('@cio/db/queries/course/reset-progress', () => ({ reopenExpiredCompletionCycle: mocks.reopenCycle }));
vi.mock('@cio/db/queries/notifications', () => ({
  listLearningPathDeadlineReminders: mocks.pathRows,
  EmailPreferenceLookupCache: class {
    shouldSend = mocks.shouldSend;
  }
}));
vi.mock('@cio/db/queries/organization', () => ({ getOrganizationById: mocks.getOrganization }));
vi.mock('@cio/email', () => ({
  buildEmailBranding: () => ({}),
  buildEmailFromName: () => 'MP Learning'
}));
vi.mock('@cio/jobs', () => ({ enqueueEmailSend: mocks.enqueue }));
vi.mock('@cio/core/config/dashboard-url', () => ({ getDashboardBaseUrl: () => 'https://training.example.test' }));
vi.mock('@cio/core/services/email/localization', () => ({ getStudentEmailDeliveryLocale: () => 'vi' }));
vi.mock('../../utils/logger', () => ({ log: { info: vi.fn(), error: vi.fn() } }));

import {
  processAssignmentDueReminderScan,
  processLearningPathDueReminderScan,
  processRecertificationExpiryScan
} from './learning-reminder-scans';

describe('learning reminder workers with mocked delivery', () => {
  const now = '2026-11-22T19:00:00.000Z'; // Monday 02:00 in Vietnam, still Sunday in UTC.
  const assignment = {
    organizationId: 'org',
    enrollmentId: 'assigned',
    courseId: 'course',
    courseTitle: 'Xác minh khách hàng',
    profileId: 'learner',
    groupMemberId: 'member',
    email: 'learner@example.test',
    validUntil: '2026-11-20T00:00:00.000Z',
    kind: 'ASSIGNED',
    dueDate: '2026-11-29T19:00:00.000Z',
    daysUntilDue: 7
  };

  beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(now));
    mocks.getOrganization.mockResolvedValue({ name: 'MP Learning' });
    mocks.shouldSend.mockResolvedValue(true);
    mocks.enqueue.mockResolvedValue(undefined);
  });

  afterEach(() => vi.useRealTimers());

  it('scans due dates on the Vietnam calendar and respects learner preferences', async () => {
    mocks.assignmentRows.mockResolvedValue([
      assignment,
      {
        ...assignment,
        enrollmentId: 'disabled',
        profileId: 'opted-out',
        email: 'opted-out@example.test',
        daysUntilDue: 0
      }
    ]);
    mocks.shouldSend.mockImplementation(async ({ recipientProfileId }) => recipientProfileId !== 'opted-out');
    expect(await processAssignmentDueReminderScan()).toEqual({ scanned: 2, enqueued: 1, includeOverdue: true });
    expect(mocks.assignmentRows).toHaveBeenCalledWith({ daysBefore: [7, 0], includeOverdue: true });
    expect(mocks.enqueue).toHaveBeenCalledTimes(1);
    expect(mocks.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({
        template: 'assignmentDueReminder',
        to: 'learner@example.test',
        fields: expect.objectContaining({ daysUntilDue: 7, courseUrl: 'https://training.example.test/courses/course' })
      }),
      { idempotencyKey: 'assignment-due:assigned:before_7:2026-11-23' }
    );
    vi.setSystemTime(new Date('2026-11-23T19:00:00.000Z'));
    mocks.assignmentRows.mockResolvedValue([]);
    expect(await processAssignmentDueReminderScan()).toMatchObject({ includeOverdue: false });
  });

  it('reopens each cycle once and only assigns a new due date to assigned learners', async () => {
    mocks.expiredRows.mockResolvedValue([
      assignment,
      { ...assignment, kind: 'SELF', enrollmentId: 'self', profileId: 'self-learner' }
    ]);
    mocks.reopenCycle.mockResolvedValueOnce(2).mockResolvedValueOnce(1).mockResolvedValue(null);
    expect(await processRecertificationExpiryScan()).toEqual({ scanned: 2, reopened: 2 });
    expect(mocks.reopenCycle).toHaveBeenCalledWith(mocks.tx, {
      courseId: 'course',
      groupMemberId: 'member',
      profileId: 'learner'
    });
    const expectedDue = new Date(Date.parse(now) + 30 * 86_400_000).toISOString();
    expect(mocks.updateDueDate).toHaveBeenCalledTimes(1);
    expect(mocks.updateDueDate).toHaveBeenCalledWith('assigned', expectedDue, mocks.tx);
    expect(mocks.enqueue).toHaveBeenCalledTimes(1);
    expect(mocks.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ template: 'recertificationReopened', to: assignment.email }),
      { idempotencyKey: 'recertification-reopened:assigned:' + assignment.validUntil }
    );
    expect(await processRecertificationExpiryScan()).toEqual({ scanned: 2, reopened: 0 });
    expect(mocks.enqueue).toHaveBeenCalledTimes(1);
  });

  it('queues plan reminders separately with a stable assignment and milestone key', async () => {
    const row = { ...assignment, assignmentId: 'path-assignment', pathId: 'path', title: 'Telesales' };
    mocks.pathRows.mockResolvedValue([row, { ...row, profileId: 'opted-out' }]);
    mocks.shouldSend.mockImplementation(async ({ recipientProfileId }) => recipientProfileId !== 'opted-out');
    expect(await processLearningPathDueReminderScan()).toEqual({ scanned: 2, enqueued: 1 });
    expect(mocks.enqueue).toHaveBeenCalledTimes(1);
    expect(mocks.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({
        template: 'learningPathDueReminder',
        learningPathReminder: { assignmentId: row.assignmentId, dueDate: row.dueDate, daysUntilDue: 7 },
        fields: expect.objectContaining({ myLearningUrl: 'https://training.example.test/lms/mylearning' })
      }),
      { idempotencyKey: `path-deadline:${row.assignmentId}:${row.dueDate}:7`, removeOnComplete: { age: 172_800 } }
    );
  });
});
