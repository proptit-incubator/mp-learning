import { beforeEach, describe, expect, it, vi } from 'vitest';

const { unsafe } = vi.hoisted(() => ({ unsafe: vi.fn() }));

vi.mock('@db/drizzle', async () => {
  const { drizzle } = await import('drizzle-orm/postgres-js');
  const db = drizzle.mock();
  const client = Object.assign(db.$client, {
    unsafe,
    begin: (run: (client: unknown) => Promise<unknown>) => run(client)
  });

  return { db };
});

import { listReviewedPracticeCallsForProfile } from '@db/queries/practice/practice';

function makeCall(id: string, overrides = {}) {
  return {
    id,
    organizationId: 'org-a',
    scenarioOrgId: 'org-a',
    profileId: 'learner-a',
    status: 'ENDED',
    scenarioTitle: `Scenario ${id}`,
    startedAt: '2026-01-01T00:00:00Z',
    reviewedAt: '2026-11-24T17:30:00Z' as string | null,
    feedbackSeenRevision: null as string | null,
    reviewedBy: 'reviewer' as string | null,
    reviewScore: 80 as number | null,
    score: 100,
    ...overrides
  };
}

describe('learner coaching feedback query', () => {
  let calls: ReturnType<typeof makeCall>[];

  beforeEach(() => {
    calls = [
      ...Array.from({ length: 21 }, (_, index) =>
        makeCall(`review-${String(index).padStart(2, '0')}`, {
          feedbackSeenRevision: index === 0 ? '2026-11-23T17:30:00Z' : null
        })
      ),
      makeCall('latest', {
        reviewedAt: '2026-11-25T17:30:00Z',
        reviewScore: null,
        feedbackSeenRevision: '2026-11-25T17:30:00Z'
      }),
      ...Array.from({ length: 35 }, (_, index) =>
        makeCall(`ai-${index}`, {
          startedAt: '2026-11-25T00:00:00Z',
          reviewedAt: null,
          reviewedBy: null,
          reviewScore: null
        })
      ),
      makeCall('peer', { profileId: 'learner-b' }),
      makeCall('foreign-org', { organizationId: 'org-b', scenarioOrgId: 'org-b' }),
      makeCall('foreign-scenario', { scenarioOrgId: 'org-b' }),
      makeCall('self-reviewed', { reviewedBy: 'learner-a' }),
      makeCall('missing-reviewer', { reviewedBy: null }),
      makeCall('missing-date', { reviewedAt: null }),
      makeCall('active', { status: 'ACTIVE' })
    ];

    unsafe.mockReset().mockImplementation((sql: string, params: unknown[] = []) => {
      if (sql.startsWith('set transaction')) {
        expect(sql).toContain('isolation level repeatable read read only');
        return [];
      }

      expect(sql).toContain('"practice_call"."organization_id" = $1');
      expect(sql).toContain('"practice_call"."profile_id" = $2');
      expect(sql).toContain('"practice_call"."status" = $3');
      expect(sql).toContain('"practice_scenario"."organization_id" = $4');
      expect(sql).toContain('"practice_call"."reviewed_at" is not null');
      expect(sql).toContain('"practice_call"."reviewed_by" is not null');
      expect(sql).toContain('"practice_call"."reviewed_by" <> "practice_call"."profile_id"');
      const reviewed = calls.filter(
        (call) =>
          call.organizationId === params[0] &&
          call.profileId === params[1] &&
          call.status === params[2] &&
          call.scenarioOrgId === params[3] &&
          call.reviewedAt &&
          call.reviewedBy &&
          call.reviewedBy !== call.profileId
      );

      if (sql.includes('count(*)')) return { values: async () => [[reviewed.length]] };

      expect(sql).toContain('order by "practice_call"."reviewed_at" desc, "practice_call"."id" desc');
      expect(sql).toContain('limit $5');
      expect(params[4]).toBe(20);
      expect(sql.split(' from ')[0]).toBe(
        'select "practice_call"."id", "practice_scenario"."title", "practice_call"."reviewed_at", "practice_call"."review_score", coalesce("practice_call"."feedback_seen_revision" = "practice_call"."reviewed_at", false)'
      );
      const offset = Number(params[5] ?? 0);
      const rows = reviewed
        .sort((left, right) => right.reviewedAt!.localeCompare(left.reviewedAt!) || right.id.localeCompare(left.id))
        .slice(offset, offset + 20);
      return {
        values: async () =>
          rows.map((call) => [
            call.id,
            call.scenarioTitle,
            call.reviewedAt,
            call.reviewScore,
            call.feedbackSeenRevision === call.reviewedAt
          ])
      };
    });
  });

  it('returns human reviews outside the history cutoff with deterministic pages and minimal fields', async () => {
    const first = await listReviewedPracticeCallsForProfile('org-a', 'learner-a', 1, 20);
    const second = await listReviewedPracticeCallsForProfile('org-a', 'learner-a', 2, 20);
    expect(first).toMatchObject({ total: 22, page: 1, totalPages: 2 });
    expect(first.calls[0]).toEqual({
      id: 'latest',
      scenarioTitle: 'Scenario latest',
      reviewedAt: expect.stringContaining('2026-11-25'),
      reviewScore: null,
      seen: true
    });
    expect(first.calls.slice(1).map((call) => call.id)).toEqual(
      Array.from({ length: 19 }, (_, index) => `review-${String(20 - index).padStart(2, '0')}`)
    );
    expect(second.calls.map((call) => call.id)).toEqual(['review-01', 'review-00']);
    expect(second.calls.every((call) => call.seen === false)).toBe(true);
    expect(second).toMatchObject({ total: 22, page: 2, totalPages: 2 });
  });

  it('isolates both the organization and owner and clamps out-of-range pages', async () => {
    const peer = await listReviewedPracticeCallsForProfile('org-a', 'learner-b', 999, 20);
    expect(peer).toMatchObject({ total: 1, page: 1, totalPages: 1, calls: [{ id: 'peer' }] });
    const foreign = await listReviewedPracticeCallsForProfile('org-b', 'learner-a', 1, 20);
    expect(foreign).toMatchObject({ total: 1, calls: [{ id: 'foreign-org' }] });
    expect(await listReviewedPracticeCallsForProfile('org-a', 'unknown', 2, 20)).toEqual({
      calls: [],
      total: 0,
      page: 1,
      totalPages: 1
    });
  });
});
