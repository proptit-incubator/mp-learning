import { authMiddleware } from '@api/middlewares/auth';
import { orgMemberMiddleware } from '@api/middlewares/org-member';
import { getLearnerQuickReferenceLibrary, getQuickReferenceReviewQueue } from '@api/services/course/quick-reference';
import { handleError } from '@api/utils/errors';
import { Hono } from '@api/utils/hono';
import { ZQuickReferenceLibraryQuery, ZQuickReferenceReviewQuery } from '@cio/utils/validation/course';
import { zValidator } from '@hono/zod-validator';

export const quickReferenceLibraryRouter = new Hono()
  .use('*', async (c, next) => {
    c.header('Cache-Control', 'private, no-store');
    await next();
  })
  .get('/review-queue', authMiddleware, orgMemberMiddleware, zValidator('query', ZQuickReferenceReviewQuery), async (c) => {
    try {
      const data = await getQuickReferenceReviewQueue(c.get('orgId')!, c.get('user')!.id, c.req.valid('query'));
      return c.json({ success: true as const, data });
    } catch (error) {
      return handleError(c, error, 'Failed to list quick reference reviews');
    }
  })
  .get('/', authMiddleware, orgMemberMiddleware, zValidator('query', ZQuickReferenceLibraryQuery), async (c) => {
    try {
      const savedOnly = c.req.valid('query').saved === 'true';
      const data = await getLearnerQuickReferenceLibrary(c.get('orgId')!, c.get('user')!.id, savedOnly);
      return c.json({ success: true, data });
    } catch (error) {
      return handleError(c, error, 'Failed to list quick references');
    }
  });
