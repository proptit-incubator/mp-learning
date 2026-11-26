import { beforeEach, describe, expect, it, vi } from 'vitest';

const requests = vi.hoisted(() => ({ pending: vi.fn(), recent: vi.fn() }));

vi.mock('$lib/utils/services/api', () => ({
  BaseApi: class {
    async execute({ requestFn }: { requestFn: () => Promise<Response> }) {
      const result = await (await requestFn()).json();
      return result.success ? result : undefined;
    }
  },
  classroomio: {
    practice: { calls: { results: { $get: requests.recent, pending: { $get: requests.pending } } } }
  }
}));

vi.mock('$lib/utils/store/org', async () => {
  const { writable } = await import('svelte/store');
  return { currentOrg: writable({ id: 'org-a' }) };
});

vi.mock('$lib/utils/store/user', async () => {
  const { writable } = await import('svelte/store');
  return { profile: writable({ id: 'reviewer-a' }) };
});

import { currentOrg } from '$lib/utils/store/org';
import { profile } from '$lib/utils/store/user';
import { PracticeResultsApi } from './practice-results.svelte';
import { practiceResultsBackHref, practiceResultsSearch } from '../utils/practice-results-context';

function queueResponse(id: string, page = 1) {
  return Response.json({ success: true, data: { calls: [{ id }], page, total: 60, totalPages: 3, scenarioOptions: [] } });
}

function recentResponse(id: string) {
  return Response.json({ success: true, data: [{ id }] });
}

describe('practice results workspace requests', () => {
  beforeEach(() => {
    currentOrg.update((org) => ({ ...org, id: 'org-a' }));
    profile.update((account) => ({ ...account, id: 'reviewer-a' }));
    requests.pending.mockReset().mockImplementation(async () => queueResponse('first'));
    requests.recent.mockReset().mockImplementation(async () => recentResponse('first'));
  });

  it('keeps only the newest pending page and ignores responses from a previous organization', async () => {
    const api = new PracticeResultsApi();
    api.loadScope('org-a', 'reviewer-a', 1);
    await vi.waitFor(() => expect(api.pending?.calls[0].id).toBe('first'));

    const earlierPage = Promise.withResolvers<Response>();
    const latestPage = Promise.withResolvers<Response>();
    requests.pending.mockReturnValueOnce(earlierPage.promise).mockReturnValueOnce(latestPage.promise);
    const earlier = api.loadPending(2);
    const latest = api.loadPending(3);
    latestPage.resolve(queueResponse('latest', 3));
    await latest;
    earlierPage.resolve(queueResponse('earlier', 2));
    await earlier;
    expect(api.pending?.calls[0].id).toBe('latest');
    expect(api.pendingPage).toBe(3);

    const oldPending = Promise.withResolvers<Response>();
    const oldRecent = Promise.withResolvers<Response>();
    requests.pending.mockReturnValueOnce(oldPending.promise);
    requests.recent.mockReturnValueOnce(oldRecent.promise);
    const pending = api.loadPending(2);
    const recent = api.loadRecent();

    currentOrg.update((org) => ({ ...org, id: 'org-b' }));
    requests.pending.mockResolvedValueOnce(queueResponse('org-b'));
    requests.recent.mockResolvedValueOnce(recentResponse('org-b'));
    api.loadScope('org-b', 'reviewer-a', 1);
    expect(api.pending).toBeNull();
    expect(api.recent).toBeNull();
    await vi.waitFor(() => {
      expect(api.pending?.calls[0].id).toBe('org-b');
      expect(api.recent?.[0].id).toBe('org-b');
    });

    oldPending.resolve(queueResponse('org-a', 2));
    oldRecent.resolve(recentResponse('org-a'));
    await Promise.all([pending, recent]);
    expect(api.pending?.calls[0].id).toBe('org-b');
    expect(api.recent?.[0].id).toBe('org-b');
    expect(api.pendingPage).toBe(1);
  });

  it('keeps pending errors and retries independent of recent loading', async () => {
    const api = new PracticeResultsApi();
    const recent = Promise.withResolvers<Response>();
    requests.pending.mockResolvedValueOnce(Response.json({ success: false }));
    requests.recent.mockReturnValueOnce(recent.promise);
    api.loadScope('org-a', 'reviewer-a', 3);

    await vi.waitFor(() => expect(api.isLoadingPending).toBe(false));
    expect(api.pending).toBeNull();
    expect(api.isLoadingRecent).toBe(true);

    requests.pending.mockResolvedValueOnce(queueResponse('recovered', 2));
    await api.loadPending();
    expect(requests.pending.mock.calls.at(-1)).toEqual([{ query: { page: '3' } }]);
    expect(api.pendingPage).toBe(2);
    expect(api.pending?.calls[0].id).toBe('recovered');
    expect(api.isLoadingRecent).toBe(true);

    recent.resolve(recentResponse('recent'));
    await vi.waitFor(() => expect(api.recent?.[0].id).toBe('recent'));
  });

  it('ignores stale filters and same-organization account changes', async () => {
    const api = new PracticeResultsApi();
    api.loadScope('org-a', 'reviewer-a', 1);
    await vi.waitFor(() => expect(api.pending?.calls[0].id).toBe('first'));

    const oldFilter = Promise.withResolvers<Response>();
    const oldAccount = Promise.withResolvers<Response>();
    requests.pending.mockReturnValueOnce(oldFilter.promise).mockReturnValueOnce(oldAccount.promise);
    const first = api.loadPending(1, { waiting48h: true });
    const scenarioId = '219e700b-1572-4f84-b40e-751560e4fe47';
    const second = api.loadPending(1, { scenarioId });
    expect(requests.pending.mock.calls.at(-1)).toEqual([{ query: { page: '1', scenarioId } }]);
    oldFilter.resolve(queueResponse('old-filter'));
    await first;
    expect(api.pending).toBeNull();
    expect(api.isLoadingPending).toBe(true);

    profile.update((account) => ({ ...account, id: 'reviewer-b' }));
    requests.pending.mockResolvedValueOnce(queueResponse('new-account'));
    api.loadScope('org-a', 'reviewer-b', 1);
    await vi.waitFor(() => expect(api.pending?.calls[0].id).toBe('new-account'));
    oldAccount.resolve(queueResponse('old-account'));
    await second;
    expect(api.pending?.calls[0].id).toBe('new-account');
    expect(api.filters).toEqual({});
  });
});

describe('practice results return navigation', () => {
  it('restores only the recognized mode and safe page from the review link', () => {
    expect(practiceResultsBackHref(new URLSearchParams(practiceResultsSearch('pending', 3)))).toBe(
      '/practice?practiceResults=pending&practicePage=3'
    );
    expect(practiceResultsBackHref(new URLSearchParams('practiceResults=recent&practicePage=3'))).toBe(
      '/practice?practiceResults=recent&practicePage=3'
    );
    expect(practiceResultsBackHref(new URLSearchParams('practiceResults=pending&practicePage=1e2'))).toBe(
      '/practice?practiceResults=pending'
    );
    expect(practiceResultsBackHref(new URLSearchParams('practiceResults=unknown'))).toBe('/practice');
  });

  it('preserves validated scenario and waiting filters through recent mode and rejects arbitrary URL values', () => {
    const scenarioId = '219e700b-1572-4f84-b40e-751560e4fe47';
    const query = practiceResultsSearch('recent', 2, { scenarioId, waiting48h: true });
    expect(practiceResultsBackHref(new URLSearchParams(query))).toBe(
      `/practice?practiceResults=recent&practicePage=2&practiceScenario=${scenarioId}&practiceWaiting48h=true`
    );
    expect(practiceResultsBackHref(new URLSearchParams('practiceResults=pending&practiceScenario=employee&practiceWaiting48h=yes'))).toBe(
      '/practice?practiceResults=pending'
    );
  });
});
