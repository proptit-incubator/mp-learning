import { describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import { internalLearning } from './internal-learning';

describe('internal learning surfaces', () => {
  const app = new Hono().use('*', internalLearning).all('*', (context) => context.text('ok'));

  it.each([
    ['GET', '/learning-paths'],
    ['GET', '/learning-paths/mine'],
    ['GET', '/learning-paths/evaluations-mine'],
    ['GET', '/learning-paths/plan-id/evaluation'],
    ['PUT', '/learning-paths/plan-id/evaluation'],
    ['POST', '/learning-paths/plan-id/evaluation'],
    ['GET', '/learning-paths/team'],
    ['GET', '/learning-paths/team-actions'],
    ['GET', '/learning-paths/courses'],
    ['GET', '/learning-paths/roles'],
    ['GET', '/learning-paths/role-targets'],
    ['GET', '/learning-paths/practice-scenarios'],
    ['POST', '/learning-paths/plan-id/qa/employee-id'],
    ['GET', '/learning-paths/plan-id/progress'],
    ['GET', '/learning-paths/plan-id/progress/employee-id/courses'],
    ['GET', '/learning-paths/plan-id/progress/employee-id/courses?team=1'],
    ['GET', '/learning-paths/plan-id/progress-export'],
    ['GET', '/learning-paths/plan-id/role-rules'],
    ['PUT', '/learning-paths/plan-id/role-rules'],
    ['PUT', '/learning-paths/plan-id/lifecycle'],
    ['PUT', '/learning-paths/plan-id/reminders'],
    ['GET', '/learning-paths/plan-id/deadline/employee-id'],
    ['PUT', '/learning-paths/plan-id/deadline/employee-id'],
    ['POST', '/learning-paths'],
    ['POST', '/learning-paths/plan-id/assign']
  ])('serves learning path %s %s', async (method, pathname) => {
    expect((await app.request(pathname, { method })).status).toBe(200);
  });

  it('does not serve unreviewed learning path children', async () => {
    expect((await app.request('/learning-paths/export-all')).status).toBe(404);
    expect((await app.request('/learning-paths/team-actions/export')).status).toBe(404);
    expect((await app.request('/learning-paths/team-actions-extra')).status).toBe(404);
    expect((await app.request('/learning-paths/plan-id/qa/employee-id/export')).status).toBe(404);
    expect((await app.request('/learning-paths/plan-id/progress/employee-id')).status).toBe(404);
    expect((await app.request('/learning-paths/plan-id/progress/employee-id/courses/export')).status).toBe(404);
  });

  it.each(['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'])('blocks %s required course details', async (method) => {
    const response = await app.request('/learning-paths/plan-id/progress/employee-id/courses', { method });
    expect(response.status).toBe(404);
  });

  it.each(['HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'])('blocks %s team actions', async (method) => {
    const response = await app.request('/learning-paths/team-actions', { method });
    expect(response.status).toBe(404);
  });

  it.each([
    '/course/slug/example',
    '/course/123/payment-request',
    '/widgets/demo',
    '/org-site/course/demo',
    '/org-site/og/mp',
    '/organization/courses/public',
    '/organization/tags/public',
    '/onboarding/create-org',
    '/onboarding/update-metadata',
    '/account/workspaces',
    '/account/workspaces/legacy-id',
    '/account/usage',
    '/organization/join',
    '/organization/plan/activate',
    '/organization/plan/early-adopter-event',
    '/domain/request',
    '/v1/organization/landing-page/featured-courses',
    '/public-api/v1/organization/landing-page/featured-courses'
  ])('retires %s', async (pathname) => {
    const response = await app.request(pathname);
    expect(response.status).toBe(404);
  });

  it.each(['POST', 'DELETE'])('blocks %s organization creation and deletion', async (method) => {
    const response = await app.request('/organization', { method });
    expect(response.status).toBe(404);
  });

  it('preserves operational settings updates', async () => {
    const updateApp = new Hono().use('*', internalLearning).put('/organization', (context) => context.text('ok'));
    const response = await updateApp.request('/organization', { method: 'PUT' });
    expect(response.status).toBe(200);
  });

  it.each([
    ['POST', '/organization/team/invite'],
    ['GET', '/organization/link-invite'],
    ['POST', '/organization/link-invite'],
    ['PATCH', '/organization/team/42'],
    ['DELETE', '/organization/team/42'],
    ['POST', '/invite/organization/token/accept'],
    ['GET', '/invite/link/token/preview'],
    ['POST', '/invite/r/token/accept']
  ])('retires team invitation %s %s because roles are granted from Employees', async (method, pathname) => {
    const response = await app.request(pathname, { method });
    expect(response.status).toBe(404);
  });

  it.each([
    '/unsplash',
    '/dash/track',
    '/sso/discover',
    '/organization/sso',
    '/organization/token-auth',
    '/organization/widgets',
    '/agent/credits/purchase',
    '/account/invites',
    '/invite/test',
    '/license',
    '/api/auth/token-exchange',
    '/api/auth/sign-in/anonymous',
    '/api/auth/admin/impersonate-user',
    '/api/auth/sso/register',
    '/api/auth/oauth-proxy-callback',
    '/some-route-added-upstream'
  ])('serves nothing at %s, which MP Learning has not reviewed', async (pathname) => {
    const response = await app.request(pathname, { method: 'POST' });
    expect(response.status).toBe(404);
  });

  it.each([
    '/api/auth/get-session',
    '/api/auth/sign-in/email',
    '/api/auth/login-link',
    '/api/auth/reset-password/token123',
    '/session',
    '/employees/access',
    '/certificate/verify/ABCDEFGH23',
    '/community',
    '/agent/chat',
    '/practice/calls/123/stream',
    '/skills/profile/me',
    '/public-api/v1/courses',
    '/invite/organization/pending',
    '/organization/team',
    '/account',
    '/course/123',
    '/organization/first'
  ])('preserves %s', async (pathname) => {
    const response = await app.request(pathname);
    expect(response.status).toBe(200);
  });
});
