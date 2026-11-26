import { authMiddleware } from '@api/middlewares/auth';
import { orgMemberMiddleware } from '@api/middlewares/org-member';
import {
  getLearnerQuickReference,
  getQuickReferenceAuthor,
  setLearnerQuickReferenceFavorite,
  updateQuickReferenceAuthor
} from '@api/services/course/quick-reference';
import { handleError } from '@api/utils/errors';
import { Hono } from '@api/utils/hono';
import {
  ZCourseQuickReferenceAction,
  ZCourseQuickReferenceParam,
  ZQuickReferenceFavorite
} from '@cio/utils/validation/course';
import { zValidator } from '@hono/zod-validator';
import { csrf } from 'hono/csrf';

export const quickReferenceRouter = new Hono()
  .use('*', async (c, next) => {
    c.header('Cache-Control', 'private, no-store');
    await next();
  })
  .get('/author', authMiddleware, orgMemberMiddleware, zValidator('param', ZCourseQuickReferenceParam), async (c) => {
    try {
      const { courseId } = c.req.valid('param');
      const organizationId = c.get('orgId')!;
      const profileId = c.get('user')!.id;
      const data = await getQuickReferenceAuthor({ courseId, organizationId, profileId });
      return c.json({ success: true, data });
    } catch (error) {
      return handleError(c, error, 'Failed to read quick reference draft');
    }
  })
  .put(
    '/author',
    authMiddleware,
    orgMemberMiddleware,
    csrf(),
    zValidator('param', ZCourseQuickReferenceParam),
    zValidator('json', ZCourseQuickReferenceAction),
    async (c) => {
      try {
        const { courseId } = c.req.valid('param');
        const organizationId = c.get('orgId')!;
        const profileId = c.get('user')!.id;
        const data = await updateQuickReferenceAuthor({ courseId, organizationId, profileId }, c.req.valid('json'));
        return c.json({ success: true, data });
      } catch (error) {
        return handleError(c, error, 'Failed to update quick reference');
      }
    }
  )
  .put(
    '/favorite',
    authMiddleware,
    orgMemberMiddleware,
    csrf(),
    zValidator('param', ZCourseQuickReferenceParam),
    zValidator('json', ZQuickReferenceFavorite),
    async (c) => {
      try {
        const { courseId } = c.req.valid('param');
        const organizationId = c.get('orgId')!;
        const profileId = c.get('user')!.id;
        const { saved } = c.req.valid('json');
        const data = await setLearnerQuickReferenceFavorite({ courseId, organizationId, profileId }, saved);
        return c.json({ success: true, data });
      } catch (error) {
        return handleError(c, error, 'Failed to update quick reference favorite');
      }
    }
  )
  .get('/', authMiddleware, orgMemberMiddleware, zValidator('param', ZCourseQuickReferenceParam), async (c) => {
    try {
      const { courseId } = c.req.valid('param');
      const organizationId = c.get('orgId')!;
      const profileId = c.get('user')!.id;
      const data = await getLearnerQuickReference({ courseId, organizationId, profileId });
      return c.json({ success: true, data });
    } catch (error) {
      return handleError(c, error, 'Failed to read quick reference');
    }
  });
