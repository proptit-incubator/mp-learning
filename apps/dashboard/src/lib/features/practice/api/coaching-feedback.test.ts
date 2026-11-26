import { beforeEach, describe, expect, it, vi } from 'vitest';

const { request } = vi.hoisted(() => ({ request: vi.fn() }));

vi.mock('$lib/utils/services/api', () => ({
  BaseApi: class {
    async execute({ requestFn }: { requestFn: () => Promise<Response> }) {
      const result = await (await requestFn()).json();
      return result.success ? result : undefined;
    }
  },
  classroomio: { practice: { calls: { 'coaching-feedback': { $get: request } } } }
}));

vi.mock('$lib/utils/store/org', async () => {
  const { writable } = await import('svelte/store');
  return { currentOrg: writable({ id: 'org-a' }) };
});

vi.mock('$lib/utils/store/user', async () => {
  const { writable } = await import('svelte/store');
  return { profile: writable({ id: 'learner-a' }) };
});

import { currentOrg } from '$lib/utils/store/org';
import { profile } from '$lib/utils/store/user';
import { CoachingFeedbackApi } from './coaching-feedback.svelte';

function response(id: string, page = 1) {
  return Response.json({ success: true, data: { calls: [{ id }], page, total: 40, totalPages: 2 } });
}

function lastSignal(): AbortSignal {
  return request.mock.calls.at(-1)![1].init.signal;
}

describe('coaching feedback requests', () => {
  beforeEach(() => {
    currentOrg.update((org) => ({ ...org, id: 'org-a' }));
    profile.update((person) => ({ ...person, id: 'learner-a' }));
    request.mockReset();
  });

  it('aborts superseded pages and resets the feed when the organization or account changes', async () => {
    const api = new CoachingFeedbackApi();
    const first = Promise.withResolvers<Response>();
    request.mockReturnValueOnce(first.promise);
    api.loadScope('org-a', 'learner-a');
    const firstSignal = lastSignal();

    const oldPage = Promise.withResolvers<Response>();
    request.mockReturnValueOnce(oldPage.promise);
    const pendingPage = api.loadPage(2);
    const pageSignal = lastSignal();
    expect(firstSignal.aborted).toBe(true);

    currentOrg.update((org) => ({ ...org, id: 'org-b' }));
    request.mockResolvedValueOnce(response('new-org'));
    api.loadScope('org-b', 'learner-a');
    expect(pageSignal.aborted).toBe(true);
    expect(api.data).toBeNull();
    expect(api.page).toBe(1);
    await vi.waitFor(() => expect(api.data?.calls[0].id).toBe('new-org'));

    oldPage.resolve(response('stale-page', 2));
    first.resolve(response('stale-first'));
    await pendingPage;
    expect(api.data?.calls[0].id).toBe('new-org');

    const oldAccount = Promise.withResolvers<Response>();
    request.mockReturnValueOnce(oldAccount.promise);
    const pendingAccount = api.loadPage(2);
    const accountSignal = lastSignal();
    profile.update((person) => ({ ...person, id: 'learner-b' }));
    request.mockResolvedValueOnce(response('new-account'));
    api.loadScope('org-b', 'learner-b');
    expect(accountSignal.aborted).toBe(true);
    oldAccount.resolve(response('stale-account', 2));
    await pendingAccount;
    await vi.waitFor(() => expect(api.data?.calls[0].id).toBe('new-account'));
    expect(api.page).toBe(1);
    api.cancel();
    expect(lastSignal().aborted).toBe(true);
  });

  it('allows a retry and uses the server-clamped page', async () => {
    const api = new CoachingFeedbackApi();
    request.mockResolvedValueOnce(response('first'));
    api.loadScope('org-a', 'learner-a');
    await vi.waitFor(() => expect(api.data?.calls[0].id).toBe('first'));
    request.mockResolvedValueOnce(Response.json({ success: false }));
    await api.loadPage(2);
    expect(api.failed).toBe(true);
    expect(api.data).toBeNull();
    request.mockResolvedValueOnce(response('recovered', 1));
    await api.loadPage();
    expect(request.mock.calls.at(-1)?.[0]).toEqual({ query: { page: '2' } });
    expect(api.page).toBe(1);
    expect(api.failed).toBe(false);
    expect(api.data?.calls[0].id).toBe('recovered');
  });
});
