import { authMiddleware } from '@api/middlewares/auth';
import {
  readDiagnosticAuthor,
  readLearnerDiagnostic,
  submitLearnerDiagnostic,
  writeDiagnosticAuthor
} from '@api/services/course/renewal-diagnostic';
import { handleError } from '@api/utils/errors';
import { Hono } from '@api/utils/hono';
import {
  ZCourseRecertificationParam,
  ZRenewalDiagnosticAuthor,
  ZRenewalDiagnosticSubmit
} from '@cio/utils/validation/course';
import { zValidator } from '@hono/zod-validator';

export const renewalDiagnosticRouter = new Hono()
  .use('*', authMiddleware)
  .get('/author', zValidator('param', ZCourseRecertificationParam), async (context) => {
    try {
      const data = await readDiagnosticAuthor(context.req.valid('param').courseId, context.get('user')!.id);
      return context.json({ success: true, data }, 200, { 'Cache-Control': 'private, no-store' });
    } catch (error) {
      return handleError(context, error, 'Failed to read diagnostic configuration');
    }
  })
  .put(
    '/author',
    zValidator('param', ZCourseRecertificationParam),
    zValidator('json', ZRenewalDiagnosticAuthor),
    async (context) => {
      try {
        const data = await writeDiagnosticAuthor(
          context.req.valid('param').courseId,
          context.get('user')!.id,
          context.req.valid('json').config
        );
        return context.json({ success: true, data }, 200, { 'Cache-Control': 'private, no-store' });
      } catch (error) {
        return handleError(context, error, 'Failed to save diagnostic configuration');
      }
    }
  )
  .get('/', zValidator('param', ZCourseRecertificationParam), async (context) => {
    try {
      const data = await readLearnerDiagnostic(context.req.valid('param').courseId, context.get('user')!.id);
      return context.json({ success: true, data }, 200, { 'Cache-Control': 'private, no-store' });
    } catch (error) {
      return handleError(context, error, 'Failed to read diagnostic');
    }
  })
  .post(
    '/',
    zValidator('param', ZCourseRecertificationParam),
    zValidator('json', ZRenewalDiagnosticSubmit),
    async (context) => {
      try {
        const data = await submitLearnerDiagnostic(
          context.req.valid('param').courseId,
          context.get('user')!.id,
          context.req.valid('json')
        );
        return context.json({ success: true, data }, 200, { 'Cache-Control': 'private, no-store' });
      } catch (error) {
        return handleError(context, error, 'Failed to submit diagnostic');
      }
    }
  );
