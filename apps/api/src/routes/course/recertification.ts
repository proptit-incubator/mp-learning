import { authMiddleware } from '@api/middlewares/auth';
import { getCourseRecertification, startCourseRecertification } from '@api/services/course/recertification';
import { handleError } from '@api/utils/errors';
import { Hono } from '@api/utils/hono';
import { ZCourseRecertificationBody, ZCourseRecertificationParam } from '@cio/utils/validation/course';
import { zValidator } from '@hono/zod-validator';
import { csrf } from 'hono/csrf';

export const recertificationRouter = new Hono()
  .get('/', authMiddleware, zValidator('param', ZCourseRecertificationParam), async (context) => {
    try {
      const { courseId } = context.req.valid('param');
      const data = await getCourseRecertification(courseId, context.get('user')!.id);
      return context.json({ success: true, data }, 200, { 'Cache-Control': 'private, no-store' });
    } catch (error) {
      return handleError(context, error, 'Failed to read course recertification status');
    }
  })
  .post(
    '/',
    authMiddleware,
    zValidator('param', ZCourseRecertificationParam),
    csrf(),
    zValidator('json', ZCourseRecertificationBody),
    async (context) => {
      try {
        const { courseId } = context.req.valid('param');
        const data = await startCourseRecertification(courseId, context.get('user')!.id);
        return context.json({ success: true, data }, 200);
      } catch (error) {
        return handleError(context, error, 'Failed to start course recertification');
      }
    }
  );
