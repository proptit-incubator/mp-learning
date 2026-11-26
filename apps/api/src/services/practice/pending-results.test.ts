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

import {
  listPendingPracticeCallsForOrganization,
  listPracticeCallsForOrganization
} from '@db/queries/practice/practice';

function makeCall(id: string, startedAt: string, overrides = {}) {
  return {
    id,
    startedAt,
    orgId: 'org-a',
    scenarioOrgId: 'org-a',
    scenarioId: 'scenario',
    status: 'ENDED',
    endedAt: startedAt as string | null,
    reviewedAt: null as string | null,
    ...overrides
  };
}

type SyntheticCall = ReturnType<typeof makeCall>;

function summaryRow(call: SyntheticCall) {
  return [
    call.id,
    call.scenarioId,
    'Scenario',
    'Customer',
    'EASY',
    call.status,
    80,
    true,
    null,
    call.reviewedAt,
    call.startedAt,
    60,
    'learner',
    'Learner',
    'learner@example.test'
  ];
}

describe('pending practice results query', () => {
  let calls: SyntheticCall[];

  beforeEach(() => {
    calls = [
      ...Array.from({ length: 205 }, (_, index) =>
        makeCall(`recent-${index}`, '2026-11-24T00:00:00Z', { reviewedAt: '2026-11-25T00:00:00Z' })
      ),
      ...Array.from({ length: 27 }, (_, index) =>
        makeCall(`pending-${String(26 - index).padStart(2, '0')}`, '2026-01-01T00:00:00Z')
      ),
      makeCall('active', '2025-01-01T00:00:00Z', { status: 'ACTIVE' }),
      makeCall('other-org', '2025-01-01T00:00:00Z', { orgId: 'org-b', scenarioOrgId: 'org-b' }),
      makeCall('other-scenario', '2025-01-01T00:00:00Z', { scenarioOrgId: 'org-b' })
    ];

    unsafe.mockReset();
    unsafe.mockImplementation((sql: string, params: unknown[] = []) => {
      if (sql.startsWith('set transaction')) {
        expect(sql).toContain('isolation level repeatable read read only');
        return [];
      }

      if (sql.includes('from "practice_scenario"') && !sql.includes('join')) {
        expect(sql).toContain('"practice_scenario"."organization_id" = $1');
        expect(params).toEqual(['org-a']);
        return { values: async () => [['scenario', 'Scenario']] };
      }

      expect(sql).toContain('"practice_call"."organization_id" = $1');
      const orgCalls = calls.filter((call) => call.orgId === params[0]);
      if (!sql.includes('"practice_call"."reviewed_at" is null')) {
        expect(sql).toContain('order by "practice_call"."started_at" desc');
        expect(params).toEqual(['org-a', 200]);
        const rows = orgCalls.sort((left, right) => right.startedAt.localeCompare(left.startedAt)).slice(0, 200);
        return { values: async () => rows.map(summaryRow) };
      }

      expect(sql).toContain('"practice_call"."status" = $2');
      expect(sql).toContain('"practice_scenario"."organization_id" = $3');
      expect(params.slice(0, 3)).toEqual(['org-a', 'ENDED', 'org-a']);
      let pending = orgCalls.filter(
        (call) => call.status === 'ENDED' && call.reviewedAt === null && call.scenarioOrgId === params[2]
      );
      const hasScenario = sql.includes('"practice_call"."scenario_id" = $4');
      if (hasScenario) pending = pending.filter((call) => call.scenarioId === params[3]);
      if (sql.includes('"practice_call"."ended_at"')) {
        expect(sql).toContain('"practice_call"."ended_at" <= current_timestamp - interval \'48 hours\'');
        pending = pending.filter((call) => call.endedAt !== null && call.endedAt <= '2026-11-24T00:00:00Z');
      }
      const filterParamCount = hasScenario ? 4 : 3;

      if (sql.includes('count(*)')) {
        expect(params).toHaveLength(filterParamCount);
        return { values: async () => [[pending.length]] };
      }

      expect(sql).toContain('order by "practice_call"."started_at" asc, "practice_call"."id" asc');
      expect(sql).toContain(`limit $${filterParamCount + 1}`);
      expect(params[filterParamCount]).toBe(25);
      const offset = Number(params[filterParamCount + 1] ?? 0);
      if (offset) expect(sql).toContain(`offset $${filterParamCount + 2}`);

      const rows = pending
        .sort((left, right) => left.startedAt.localeCompare(right.startedAt) || left.id.localeCompare(right.id))
        .slice(offset, offset + 25);
      return { values: async () => rows.map(summaryRow) };
    });
  });

  it('finds older unreviewed calls outside the recent cutoff, with stable pages and an org-wide count', async () => {
    const recent = await listPracticeCallsForOrganization('org-a', 200);
    expect(recent).toHaveLength(200);
    expect(recent.every((call) => call.reviewedAt)).toBe(true);

    const first = await listPendingPracticeCallsForOrganization('org-a', 1, 25);
    const second = await listPendingPracticeCallsForOrganization('org-a', 2, 25);

    expect(first).toMatchObject({ total: 27, page: 1, totalPages: 2 });
    expect(second).toMatchObject({ total: 27, page: 2, totalPages: 2 });
    expect(first.calls.map((call) => call.id)).toEqual(
      Array.from({ length: 25 }, (_, index) => `pending-${String(index).padStart(2, '0')}`)
    );
    expect(second.calls.map((call) => call.id)).toEqual(['pending-25', 'pending-26']);
    expect(second.calls[0]).not.toHaveProperty('transcript');
  });

  it('combines the scenario and inclusive ended-time cutoff before counting and paging', async () => {
    calls = [
      ...calls.filter((call) => call.id.startsWith('pending-')),
      makeCall('at-cutoff', '2026-01-01T00:00:00Z', { endedAt: '2026-11-24T00:00:00Z' }),
      makeCall('too-recent', '2026-01-01T00:00:00Z', { endedAt: '2026-11-24T00:00:01Z' }),
      makeCall('unknown-end', '2026-01-01T00:00:00Z', { endedAt: null }),
      makeCall('wrong-scenario', '2026-01-01T00:00:00Z', { scenarioId: 'other' })
    ];
    const filters = { scenarioId: 'scenario', waiting48h: true };
    const first = await listPendingPracticeCallsForOrganization('org-a', 1, 25, filters);
    const second = await listPendingPracticeCallsForOrganization('org-a', 2, 25, filters);
    expect(first).toMatchObject({ total: 28, page: 1, totalPages: 2 });
    expect(first.calls.map((call) => call.id)).toContain('at-cutoff');
    expect(second.calls.map((call) => call.id)).toEqual(['pending-24', 'pending-25', 'pending-26']);
  });

  it('clamps requests to the last valid page after reviews and returns a genuine empty queue', async () => {
    expect(await listPendingPracticeCallsForOrganization('org-a', 900, 25)).toMatchObject({ page: 2, total: 27 });

    for (const call of calls.filter((call) => call.id === 'pending-25' || call.id === 'pending-26')) {
      call.reviewedAt = '2026-11-25T00:00:00Z';
    }

    const recovered = await listPendingPracticeCallsForOrganization('org-a', 2, 25);
    expect(recovered).toMatchObject({ page: 1, total: 25, totalPages: 1 });
    expect(recovered.calls).toHaveLength(25);

    calls.forEach((call) => (call.reviewedAt = '2026-11-25T00:00:00Z'));
    expect(await listPendingPracticeCallsForOrganization('org-a', 2, 25)).toEqual({
      calls: [],
      page: 1,
      total: 0,
      totalPages: 1,
      scenarioOptions: [{ id: 'scenario', title: 'Scenario' }]
    });
  });
});
