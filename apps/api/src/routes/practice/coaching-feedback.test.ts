import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ROLE } from '@cio/utils/constants';
import { Hono } from 'hono';

const { feedback, history, acknowledge } = vi.hoisted(() => ({
  feedback: vi.fn(),
  history: vi.fn(),
  acknowledge: vi.fn()
}));

vi.mock('@api/services/practice/call', () => ({
  acknowledgePracticeFeedback: acknowledge,
  listMyCoachingFeedback: feedback,
  listMyPracticeCalls: history,
  listPendingOrganizationPracticeCalls: vi.fn(),
  listOrganizationPracticeCalls: vi.fn(),
  endPracticeCall: vi.fn(),
  getPracticeCallDetail: vi.fn(),
  getPracticeCapabilities: vi.fn(),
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
      context.set('user', { id: 'learner-a' });
      context.set('session', { id: 'synthetic-session' });
      context.set('orgRoles', roles);
    }
    await next();
  });
  return app.route('/calls', practiceCallsRouter);
}

describe('learner coaching feedback route', () => {
  const headers = { 'cio-org-id': 'org-a' };
  const route = '/calls/coaching-feedback';
  const data = { calls: [], total: 0, page: 1, totalPages: 1 };

  beforeEach(() => {
    feedback.mockReset().mockResolvedValue(data);
    history.mockReset();
    acknowledge.mockReset();
  });

  it.each([ROLE.STUDENT, ROLE.ADMIN, ROLE.TUTOR])('uses the authenticated owner for role %s', async (role) => {
    const response = await makeApp({ 'org-a': role }).request(`${route}?page=2`, { headers });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: true, data });
    expect(feedback.mock.calls).toEqual([['org-a', 'learner-a', 2]]);
    expect(history).not.toHaveBeenCalled();
  });

  it('rejects unauthenticated and nonmember organization requests', async () => {
    expect((await makeApp(null).request(route, { headers })).status).toBe(401);
    expect((await makeApp({ 'org-b': ROLE.STUDENT }).request(route, { headers })).status).toBe(403);
    expect((await makeApp({ 'org-a': ROLE.STUDENT }).request(route)).status).toBe(400);
    expect(feedback).not.toHaveBeenCalled();
  });

  it('rejects invalid pages and caller-supplied owner or organization parameters', async () => {
    const app = makeApp({ 'org-a': ROLE.STUDENT });
    for (const query of [
      'page=0',
      'page=-1',
      'page=1.5',
      'page=1e2',
      'page=9007199254740992',
      'profileId=peer',
      'organizationId=org-b'
    ]) {
      expect((await app.request(`${route}?${query}`, { headers })).status).toBe(400);
    }
    expect(feedback).not.toHaveBeenCalled();
    expect((await app.request(route, { headers })).status).toBe(200);
    expect(feedback.mock.calls).toEqual([['org-a', 'learner-a', 1]]);
  });

  it.each([ROLE.STUDENT, ROLE.ADMIN, ROLE.TUTOR])(
    'passes the authenticated member and revision for role %s',
    async (role) => {
      const callId = '12345678-1234-4234-8234-123456789abc';
      const reviewedAt = '2026-11-25T17:30:00Z';
      const receipt = { reviewedAt, seen: true };
      acknowledge.mockResolvedValue(receipt);
      const app = makeApp({ 'org-a': role });
      const response = await app.request(`/calls/${callId}/feedback-seen`, {
        method: 'PUT',
        headers: { ...headers, 'content-type': 'application/json' },
        body: JSON.stringify({ reviewedAt })
      });
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ success: true, data: receipt });
      expect(acknowledge.mock.calls).toEqual([['org-a', 'learner-a', callId, reviewedAt]]);
    }
  );

  it('rejects unauthenticated, nonmember, missing organization and malformed receipt requests', async () => {
    const route = '/calls/12345678-1234-4234-8234-123456789abc/feedback-seen';
    const reviewedAt = '2026-11-25T17:30:00Z';
    const request = {
      method: 'PUT',
      headers: { ...headers, 'content-type': 'application/json' },
      body: JSON.stringify({ reviewedAt })
    };
    expect((await makeApp(null).request(route, request)).status).toBe(401);
    expect((await makeApp({ 'org-b': ROLE.STUDENT }).request(route, request)).status).toBe(403);
    const app = makeApp({ 'org-a': ROLE.STUDENT });
    expect((await app.request(route, { ...request, headers: { 'content-type': 'application/json' } })).status).toBe(
      400
    );
    for (const payload of [
      { reviewedAt: 'invalid' },
      { reviewedAt, profileId: 'peer' },
      { reviewedAt, organizationId: 'org-b' }
    ]) {
      expect((await app.request(route, { ...request, body: JSON.stringify(payload) })).status).toBe(400);
    }
    expect(acknowledge).not.toHaveBeenCalled();
  });
});
