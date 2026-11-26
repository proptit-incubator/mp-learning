import { authMiddleware } from '@api/middlewares/auth';
import { orgMemberMiddleware } from '@api/middlewares/org-member';
import {
  getApplicationFeedback,
  getTrainingFeedback,
  saveApplicationFeedback,
  saveTrainingFeedback
} from '@api/services/course/training-feedback';
import { handleError } from '@api/utils/errors';
import { Hono } from '@api/utils/hono';
import {
  ZCourseApplicationFeedback,
  ZCourseTrainingFeedback,
  ZCourseTrainingFeedbackParam
} from '@cio/utils/validation/course';
import { zValidator } from '@hono/zod-validator';
import { csrf } from 'hono/csrf';

export const trainingFeedbackRouter = new Hono()
  .get('/', authMiddleware, orgMemberMiddleware, zValidator('param', ZCourseTrainingFeedbackParam), async (c) => {
    try {
      const { courseId } = c.req.valid('param');
      const organizationId = c.get('orgId')!;
      const profileId = c.get('user')!.id;
      const data = await getTrainingFeedback({ organizationId, courseId, profileId });
      return c.json({ success: true, data }, 200, { 'Cache-Control': 'private, no-store' });
    } catch (error) {
      return handleError(c, error, 'Failed to read training feedback');
    }
  })
  .put(
    '/',
    authMiddleware,
    orgMemberMiddleware,
    zValidator('param', ZCourseTrainingFeedbackParam),
    csrf(),
    zValidator('json', ZCourseTrainingFeedback),
    async (c) => {
      try {
        const { courseId } = c.req.valid('param');
        const organizationId = c.get('orgId')!;
        const profileId = c.get('user')!.id;
        const data = await saveTrainingFeedback({ organizationId, courseId, profileId }, c.req.valid('json'));
        return c.json({ success: true, data }, 200, { 'Cache-Control': 'private, no-store' });
      } catch (error) {
        return handleError(c, error, 'Failed to save training feedback');
      }
    }
  )
  .get('/follow-up', authMiddleware, orgMemberMiddleware, zValidator('param', ZCourseTrainingFeedbackParam), async (c) => {
    try {
      const { courseId } = c.req.valid('param');
      const organizationId = c.get('orgId')!;
      const profileId = c.get('user')!.id;
      const data = await getApplicationFeedback({ organizationId, courseId, profileId });
      return c.json({ success: true, data }, 200, { 'Cache-Control': 'private, no-store' });
    } catch (error) {
      return handleError(c, error, 'Failed to read application feedback');
    }
  })
  .put(
    '/follow-up',
    authMiddleware,
    orgMemberMiddleware,
    zValidator('param', ZCourseTrainingFeedbackParam),
    csrf(),
    zValidator('json', ZCourseApplicationFeedback),
    async (c) => {
      try {
        const { courseId } = c.req.valid('param');
        const organizationId = c.get('orgId')!;
        const profileId = c.get('user')!.id;
        const data = await saveApplicationFeedback({ organizationId, courseId, profileId }, c.req.valid('json'));
        return c.json({ success: true, data }, 200, { 'Cache-Control': 'private, no-store' });
      } catch (error) {
        return handleError(c, error, 'Failed to save application feedback');
      }
    }
  );
