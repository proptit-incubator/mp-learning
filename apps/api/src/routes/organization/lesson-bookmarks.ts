import { Hono } from '@api/utils/hono';
import { authMiddleware } from '@api/middlewares/auth';
import { orgMemberMiddleware } from '@api/middlewares/org-member';
import { getLessonBookmark, listLessonBookmarks, setLessonBookmark } from '@api/services/course/lesson-bookmarks';
import { handleError } from '@api/utils/errors';
import { ZLessonBookmarkList, ZLessonBookmarkParam, ZLessonBookmarkSave } from '@cio/utils/validation/course';
import { zValidator } from '@hono/zod-validator';

export const lessonBookmarksRouter = new Hono()
  .use('*', async (c, next) => {
    c.header('Cache-Control', 'private, no-store');
    await next();
  })
  .get('/', authMiddleware, orgMemberMiddleware, zValidator('query', ZLessonBookmarkList), async (c) => {
    try {
      const { page } = c.req.valid('query');
      const data = await listLessonBookmarks(c.req.header('cio-org-id')!, c.get('user')!.id, page);
      return c.json({ success: true, data });
    } catch (error) {
      return handleError(c, error, 'Failed to list saved lessons');
    }
  })
  .get('/:lessonId', authMiddleware, orgMemberMiddleware, zValidator('param', ZLessonBookmarkParam), async (c) => {
    try {
      const { lessonId } = c.req.valid('param');
      const data = await getLessonBookmark(c.req.header('cio-org-id')!, c.get('user')!.id, lessonId);
      return c.json({ success: true, data });
    } catch (error) {
      return handleError(c, error, 'Failed to fetch lesson bookmark');
    }
  })
  .put('/:lessonId', authMiddleware, orgMemberMiddleware, zValidator('param', ZLessonBookmarkParam), zValidator('json', ZLessonBookmarkSave), async (c) => {
    try {
      const { lessonId } = c.req.valid('param');
      const { saved } = c.req.valid('json');
      const data = await setLessonBookmark(c.req.header('cio-org-id')!, c.get('user')!.id, lessonId, saved);
      return c.json({ success: true, data });
    } catch (error) {
      return handleError(c, error, 'Failed to update lesson bookmark');
    }
  });
