import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ZLiveTrainingQuery } from '@cio/utils/validation/organization';
import { getOrganizationLiveTraining } from './live-training';

const { getEmployeeAccess, listOrganizationLiveTraining } = vi.hoisted(() => ({
  getEmployeeAccess: vi.fn(),
  listOrganizationLiveTraining: vi.fn()
}));

vi.mock('@cio/db/queries/organization', () => ({ getEmployeeAccess }));
vi.mock('@cio/db/queries/course/session', () => ({ listOrganizationLiveTraining }));

const now = new Date('2026-11-26T03:00:00.000Z');

describe('staff live training windows', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getEmployeeAccess.mockResolvedValue({ canManageCourses: true });
    listOrganizationLiveTraining.mockResolvedValue([]);
  });

  it('accepts only the optional bounded mode', () => {
    expect(ZLiveTrainingQuery.parse({})).toEqual({});
    expect(ZLiveTrainingQuery.parse({ mode: 'upcoming' })).toEqual({ mode: 'upcoming' });
    expect(ZLiveTrainingQuery.parse({ mode: 'recently-ended' })).toEqual({ mode: 'recently-ended' });
    expect(ZLiveTrainingQuery.safeParse({ mode: 'all' }).success).toBe(false);
    expect(ZLiveTrainingQuery.safeParse({ mode: 'recently-ended', date: '2026-11-01' }).success).toBe(false);
    expect(ZLiveTrainingQuery.safeParse({ orgId: 'other', profileId: 'other' }).success).toBe(false);
  });

  it('uses the same clock for the default upcoming and recent boundaries', async () => {
    await getOrganizationLiveTraining('org', 'actor', undefined, now);
    expect(listOrganizationLiveTraining).toHaveBeenLastCalledWith(
      'org',
      'actor',
      now,
      new Date('2026-12-26T03:00:00.000Z'),
      'upcoming'
    );
    await getOrganizationLiveTraining('org', 'actor', 'recently-ended', now);
    expect(listOrganizationLiveTraining).toHaveBeenLastCalledWith(
      'org',
      'actor',
      now,
      new Date('2026-11-19T03:00:00.000Z'),
      'recently-ended'
    );
  });

  it('returns canonical ISO timing, including the legacy duration fallback', async () => {
    listOrganizationLiveTraining.mockResolvedValue([
      { courseId: 'course', lessonId: 'lesson', lessonAt: '2026-11-24 09:30:00+07', sessionDurationMinutes: null }
    ]);
    expect(await getOrganizationLiveTraining('org', 'actor', 'recently-ended', now)).toEqual([
      {
        courseId: 'course',
        lessonId: 'lesson',
        startsAt: '2026-11-24T02:30:00.000Z',
        endsAt: '2026-11-24T03:30:00.000Z',
        sessionDurationMinutes: null
      }
    ]);
  });

  it('checks the existing course-management permission before either query', async () => {
    getEmployeeAccess.mockResolvedValue({ canManageCourses: false });
    await expect(getOrganizationLiveTraining('org', 'actor', 'upcoming', now)).rejects.toMatchObject({
      statusCode: 403
    });
    await expect(getOrganizationLiveTraining('org', 'actor', 'recently-ended', now)).rejects.toMatchObject({
      statusCode: 403
    });
    expect(getEmployeeAccess).toHaveBeenCalledWith('org', 'actor');
    expect(listOrganizationLiveTraining).not.toHaveBeenCalled();
  });
});
