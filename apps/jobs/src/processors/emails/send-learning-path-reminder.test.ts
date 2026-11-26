import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ recipients: vi.fn(), preferences: vi.fn(), send: vi.fn() }));
vi.mock('@cio/email', () => ({ sendEmail: mocks.send, deliverEmail: vi.fn() }));
vi.mock('@cio/db/queries/notifications', () => ({
  listLearningPathDeadlineReminders: mocks.recipients,
  EmailPreferenceLookupCache: class {
    shouldSend = mocks.preferences;
  }
}));
vi.mock('@cio/db/queries/course', () => ({
  isReminderDeliveryClaimedBy: vi.fn(),
  markReminderDeliverySent: vi.fn()
}));
vi.mock('@cio/core/services/email/localization', () => ({ getStudentEmailSendContext: () => ({ locale: 'vi' }) }));
vi.mock('../../utils/logger', () => ({ log: { info: vi.fn() } }));

import { processSendEmail } from './send';

describe('queued learning path deadline emails', () => {
  const guard = {
    assignmentId: '9fabf7ae-0d6e-4bd3-b4f2-f0233f021b86',
    dueDate: '2026-12-01T05:00:00.000Z',
    daysUntilDue: 7
  };
  const payload = {
    kind: 'template',
    template: 'learningPathDueReminder',
    organizationId: '5d60d461-2cf4-46a8-9908-dc32e9931b1a',
    to: 'learner@example.test',
    fields: {},
    learningPathReminder: guard
  };
  const recipient = {
    organizationId: payload.organizationId,
    email: payload.to,
    profileId: 'profile',
    dueDate: guard.dueDate,
    daysUntilDue: guard.daysUntilDue
  };

  beforeEach(() => {
    vi.resetAllMocks();
    mocks.send.mockResolvedValue([{ success: true, details: { messageId: 'mock-provider' } }]);
    mocks.preferences.mockResolvedValue(true);
  });

  it('does not send when the plan is now ineligible or the snapshot changed', async () => {
    for (const row of [
      undefined,
      { ...recipient, daysUntilDue: 0 },
      { ...recipient, dueDate: '2026-12-08T05:00:00.000Z' },
      { ...recipient, email: 'new@example.test' }
    ]) {
      mocks.recipients.mockResolvedValue(row ? [row] : []);
      expect(await processSendEmail(payload)).toEqual({ providerId: '' });
    }
    expect(await processSendEmail({ ...payload, learningPathReminder: undefined })).toEqual({ providerId: '' });
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it('checks the current notification preference before delivery', async () => {
    mocks.recipients.mockResolvedValue([recipient]);
    mocks.preferences.mockResolvedValueOnce(false);
    expect(await processSendEmail(payload)).toEqual({ providerId: '' });
    expect(mocks.send).not.toHaveBeenCalled();
    expect(await processSendEmail(payload)).toEqual({ providerId: 'mock-provider' });
    expect(mocks.send).toHaveBeenCalledTimes(1);
  });

  it('drops a reminder that went stale during preference and template lookup', async () => {
    mocks.recipients.mockResolvedValueOnce([recipient]).mockResolvedValueOnce([]);
    expect(await processSendEmail(payload)).toEqual({ providerId: '' });
    expect(mocks.recipients).toHaveBeenCalledTimes(2);
    expect(mocks.send).not.toHaveBeenCalled();
  });
});
