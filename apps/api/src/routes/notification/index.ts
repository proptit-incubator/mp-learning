import { zValidator } from '@hono/zod-validator';

import { ZNotificationListQuery, ZNotificationMarkRead } from '@cio/utils/validation/notifications';

import { authMiddleware } from '@api/middlewares/auth';
import { orgMemberMiddleware } from '@api/middlewares/org-member';
import { getMyUnreadCount, listMyNotifications, readMyNotifications } from '@api/services/notification/in-app';
import { handleError } from '@api/utils/errors';
import { Hono } from '@api/utils/hono';

export const notificationRouter = new Hono()
  .get('/', authMiddleware, orgMemberMiddleware, zValidator('query', ZNotificationListQuery), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const user = c.get('user')!;
      const data = await listMyNotifications(orgId, user.id, c.req.valid('query'));

      return c.json({ success: true as const, data });
    } catch (error) {
      return handleError(c, error, 'Failed to load notifications');
    }
  })
  .get('/unread-count', authMiddleware, orgMemberMiddleware, async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const user = c.get('user')!;
      const data = await getMyUnreadCount(orgId, user.id);

      return c.json({ success: true as const, data });
    } catch (error) {
      return handleError(c, error, 'Failed to count unread notifications');
    }
  })
  .post('/read', authMiddleware, orgMemberMiddleware, zValidator('json', ZNotificationMarkRead), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const user = c.get('user')!;
      const { ids } = c.req.valid('json');
      const data = await readMyNotifications(orgId, user.id, ids);

      return c.json({ success: true as const, data });
    } catch (error) {
      return handleError(c, error, 'Failed to mark notifications as read');
    }
  });
