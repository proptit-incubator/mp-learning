import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ROLE } from '@cio/utils/constants';
import { Hono } from 'hono';

const { pending, recent } = vi.hoisted(() => ({ pending: vi.fn(), recent: vi.fn() }));

vi.mock('@api/services/practice/call', () => ({
  acknowledgePracticeFeedback: vi.fn(),
  listPendingOrganizationPracticeCalls: pending,
  listOrganizationPracticeCalls: recent,
  endPracticeCall: vi.fn(),
  getPracticeCallDetail: vi.fn(),
  getPracticeCapabilities: vi.fn(),
  listMyPracticeCalls: vi.fn(),
  listMyCoachingFeedback: vi.fn(),
  openPracticeCallStream: vi.fn(),
  reassignPracticeCall: vi.fn(),
  regradePracticeCall: vi.fn(),
  reviewPracticeCall: vi.fn(),
  startPracticeCall: vi.fn()
}));
vi.mock('@api/services/practice/stats', () => ({ getMyPracticeStats: vi.fn(), getOrganizationPracticeStats: vi.fn() }));
vi.mock('@api/services/practice/call-session', () => ({ PracticeCallSession: vi.fn() }));
vi.mock('@api/utils/origins', () => ({ resolveTrustedBrowserOriginForCors: vi.fn() }));
vi.mock('@api/utils/websocket', () => ({ upgradeWebSocket: () => vi.fn() }));

import { practiceCallsRouter } from './calls';

function makeApp(roles: Record<string, number> | null) {
  const app = new Hono<{
    Variables: { user: { id: string }; session: { id: string }; orgRoles: Record<string, number> };
  }>();
  app.use('*', async (context, next) => {
    if (roles) {
      context.set('user', { id: 'reviewer' });
      context.set('session', { id: 'session' });
      context.set('orgRoles', roles);
    }
    await next();
  });
  return app.route('/calls', practiceCallsRouter);
}

describe('pending practice results route', () => {
  const queue = { calls: [], total: 0, page: 1, totalPages: 1, scenarioOptions: [] };
  const headers = { 'cio-org-id': 'org-a' };

  beforeEach(() => {
    pending.mockReset().mockResolvedValue(queue);
    recent.mockReset().mockResolvedValue([]);
  });

  it.each([ROLE.ADMIN, ROLE.TUTOR])(
    'allows org team role %s using the authenticated organization header',
    async (role) => {
      const app = makeApp({ 'org-a': role });
      const response = await app.request('/calls/results/pending?page=2', { headers });
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ success: true, data: queue });
      expect(pending.mock.calls).toEqual([['org-a', 2, { scenarioId: undefined, waiting48h: false }]]);
      expect(recent).not.toHaveBeenCalled();
    }
  );

  it('rejects unauthenticated, student, missing-org and cross-org requests before querying', async () => {
    const route = '/calls/results/pending';
    expect((await makeApp(null).request(route, { headers })).status).toBe(401);
    expect((await makeApp({ 'org-a': ROLE.STUDENT }).request(route, { headers })).status).toBe(403);
    expect((await makeApp({ 'org-b': ROLE.ADMIN }).request(route, { headers })).status).toBe(403);
    expect((await makeApp({ 'org-a': ROLE.ADMIN }).request(route)).status).toBe(400);
    expect(pending).not.toHaveBeenCalled();
  });

  it('validates the page and leaves recent results response compatible', async () => {
    const app = makeApp({ 'org-a': ROLE.ADMIN });
    for (const page of ['0', '-1', '1.5', '1e2', '9007199254740992']) {
      const response = await app.request(`/calls/results/pending?page=${page}`, { headers });
      expect(response.status).toBe(400);
    }
    for (const query of ['scenarioId=other-org', 'waiting48h=1', 'waiting48h=yes']) {
      expect((await app.request(`/calls/results/pending?${query}`, { headers })).status).toBe(400);
    }
    expect(pending).not.toHaveBeenCalled();

    expect((await app.request('/calls/results/pending', { headers })).status).toBe(200);
    expect(pending.mock.calls).toEqual([['org-a', 1, { scenarioId: undefined, waiting48h: false }]]);
    const scenarioId = '219e700b-1572-4f84-b40e-751560e4fe47';
    expect((await app.request(`/calls/results/pending?scenarioId=${scenarioId}&waiting48h=true&page=3`, { headers })).status).toBe(200);
    expect(pending.mock.calls.at(-1)).toEqual(['org-a', 3, { scenarioId, waiting48h: true }]);
    const response = await app.request('/calls/results', { headers });
    expect(await response.json()).toEqual({ success: true, data: [] });
    expect(recent.mock.calls).toEqual([['org-a']]);
  });
});
