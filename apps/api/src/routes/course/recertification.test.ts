import { AppError, ErrorCodes } from '@api/utils/errors';
import { Hono } from '@api/utils/hono';
import type { AuthSession } from '@api/types/auth';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { recertificationRouter } from './recertification';

const { getCourseRecertification, startCourseRecertification } = vi.hoisted(() => ({
  getCourseRecertification: vi.fn(),
  startCourseRecertification: vi.fn()
}));
vi.mock('@api/services/course/recertification', () => ({ getCourseRecertification, startCourseRecertification }));

const courseId = '9fabf7ae-0d6e-4bd3-b4f2-f0233f021b86';
const profileId = '5d60d461-2cf4-46a8-9908-dc32e9931b1a';
const path = `/course/${courseId}/recertification`;
const expiredAt = '2026-11-20T00:00:00.000Z';
const app = new Hono()
  .use('*', async (context, next) => {
    if (context.req.header('x-test-session')) {
      context.set('user', { id: profileId } as AuthSession['Variables']['user']);
      context.set('session', {} as AuthSession['Variables']['session']);
    }
    await next();
  })
  .route('/course/:courseId/recertification', recertificationRouter);

const headers = { 'x-test-session': '1', 'sec-fetch-site': 'same-origin' };

describe('course recertification router', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('checks authentication and validates course IDs before calling the service', async () => {
    for (const method of ['GET', 'POST']) {
      expect((await app.request(path, { method })).status).toBe(401);
      expect((await app.request('/course/not-a-uuid/recertification', { method, headers })).status).toBe(400);
    }
    expect(getCourseRecertification).not.toHaveBeenCalled();
    expect(startCourseRecertification).not.toHaveBeenCalled();
  });

  it('returns only the session learner status on an uncached GET', async () => {
    const data = { status: 'ready_to_start', expiredAt };
    getCourseRecertification.mockResolvedValue(data);
    const response = await app.request(path + '?profileId=another-learner', { headers });

    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    expect(await response.json()).toEqual({ success: true, data });
    expect(getCourseRecertification).toHaveBeenCalledWith(courseId, profileId);
    expect(startCourseRecertification).not.toHaveBeenCalled();
  });

  it('blocks cross-origin form posts and rejects a body selecting another learner', async () => {
    const crossOrigin = await app.request(path, {
      method: 'POST',
      headers: { ...headers, 'sec-fetch-site': 'same-site', origin: 'https://other.example.test' }
    });
    expect(crossOrigin.status).toBe(403);

    const invalid = await app.request(path, {
      method: 'POST',
      headers: { ...headers, 'content-type': 'application/json' },
      body: JSON.stringify({ profileId: 'another-learner' })
    });
    expect(invalid.status).toBe(400);
    expect(startCourseRecertification).not.toHaveBeenCalled();
  });

  it('accepts a same-origin POST without a body and preserves 409', async () => {
    const data = { status: 'in_progress', expiredAt };
    startCourseRecertification.mockResolvedValueOnce(data);
    const response = await app.request(path, { method: 'POST', headers });
    expect(await response.json()).toEqual({ success: true, data });
    expect(startCourseRecertification).toHaveBeenCalledWith(courseId, profileId);

    startCourseRecertification.mockRejectedValueOnce(new AppError('Not due', ErrorCodes.CONFLICT, 409));
    expect((await app.request(path, { method: 'POST', headers })).status).toBe(409);
  });
});
