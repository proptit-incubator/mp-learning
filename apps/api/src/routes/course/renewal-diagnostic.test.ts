import { Hono } from '@api/utils/hono';
import type { AuthSession } from '@api/types/auth';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renewalDiagnosticRouter } from './renewal-diagnostic';

const service = vi.hoisted(() => ({
  readDiagnosticAuthor: vi.fn(),
  writeDiagnosticAuthor: vi.fn(),
  readLearnerDiagnostic: vi.fn(),
  submitLearnerDiagnostic: vi.fn()
}));
vi.mock('@api/services/course/renewal-diagnostic', () => service);

const courseId = '9fabf7ae-0d6e-4bd3-b4f2-f0233f021b86';
const sectionId = '30a02417-6904-4bc0-829a-16ca56b10ec0';
const questionId = '5d60d461-2cf4-46a8-9908-dc32e9931b1a';
const first = 'da916266-0a18-482e-a976-22d014315b20';
const second = '0f876954-2127-4f64-b2a4-38391be87c94';
const revision = '3ac14492-2108-4c19-a98f-6a64152bc92b';
const question = {
  id: questionId,
  sectionId,
  text: 'Question',
  options: [
    { id: first, text: 'A' },
    { id: second, text: 'B' }
  ],
  correctOptionId: first
};
const app = new Hono()
  .use('*', async (context, next) => {
    if (context.req.header('x-test-user')) {
      context.set('user', { id: 'actor' } as AuthSession['Variables']['user']);
      context.set('session', {} as AuthSession['Variables']['session']);
    }
    await next();
  })
  .route('/course/:courseId/recertification/diagnostic', renewalDiagnosticRouter);
const url = `/course/${courseId}/recertification/diagnostic`;
const headers = { 'x-test-user': '1', 'content-type': 'application/json' };

describe('renewal diagnostic HTTP contract', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('requires authentication and takes the learner from the session', async () => {
    expect((await app.request(url)).status).toBe(401);
    service.readLearnerDiagnostic.mockResolvedValue({ status: 'unavailable' });
    const response = await app.request(url + '?profileId=other', { headers });
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(service.readLearnerDiagnostic).toHaveBeenCalledWith(courseId, 'actor');
  });

  it('rejects malformed options and unknown answer fields before invoking the service', async () => {
    const invalid = await app.request(url + '/author', {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        config: { questions: [{ ...question, options: [question.options[0], question.options[0]] }] }
      })
    });
    expect(invalid.status).toBe(400);
    const extra = await app.request(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({ revision, answers: [{ questionId, optionId: first }], profileId: 'other' })
    });
    expect(extra.status).toBe(400);
    expect(service.writeDiagnosticAuthor).not.toHaveBeenCalled();
    expect(service.submitLearnerDiagnostic).not.toHaveBeenCalled();
  });

  it('passes a valid configuration and a submission to the session-scoped services', async () => {
    service.writeDiagnosticAuthor.mockResolvedValue({ revision, config: { questions: [question] } });
    service.submitLearnerDiagnostic.mockResolvedValue({ status: 'submitted', revision, recommendations: [] });
    expect(
      (
        await app.request(url + '/author', {
          method: 'PUT',
          headers,
          body: JSON.stringify({ config: { questions: [question] } })
        })
      ).status
    ).toBe(200);
    expect(
      (
        await app.request(url, {
          method: 'POST',
          headers,
          body: JSON.stringify({ revision, answers: [{ questionId, optionId: first }] })
        })
      ).status
    ).toBe(200);
    expect(service.submitLearnerDiagnostic).toHaveBeenCalledWith(courseId, 'actor', {
      revision,
      answers: [{ questionId, optionId: first }]
    });
  });
});
