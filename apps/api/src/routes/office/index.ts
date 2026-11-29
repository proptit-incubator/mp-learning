import { zValidator } from '@hono/zod-validator';

import {
  ZOfficeHistoryQuery,
  ZOfficeLayoutUpdate,
  ZOfficePreferences,
  ZOfficePurchase,
  ZOfficeSettings
} from '@cio/utils/validation/office';

import { authMiddleware } from '@api/middlewares/auth';
import { orgAdminMiddleware } from '@api/middlewares/org-admin';
import { orgMemberMiddleware } from '@api/middlewares/org-member';
import { getOfficeColleagues } from '@api/services/office/colleagues';
import {
  acknowledgeOfficeLevelUp,
  getOfficeHistory,
  getOfficeOverview,
  markOfficeInventoryAsSeen,
  updateOfficePreferences
} from '@api/services/office/overview';
import { getOfficeSettings, updateOfficeSettings } from '@api/services/office/settings';
import { listOfficeShop, purchaseOfficeItem } from '@api/services/office/shop';
import { saveOfficeLayout } from '@api/services/office/workspace';
import { handleError } from '@api/utils/errors';
import { Hono } from '@api/utils/hono';

/**
 * MP Office: every learner route acts on the signed-in person only and none takes a profile id from the client.
 * The one route that returns other people, `/colleagues`, is read-only and limited to the caller's organization.
 */
export const officeRouter = new Hono()
  .get('/settings', authMiddleware, orgAdminMiddleware, async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const data = await getOfficeSettings(orgId);

      return c.json({ success: true as const, data });
    } catch (error) {
      return handleError(c, error, 'Failed to fetch MP Office settings');
    }
  })
  .put('/settings', authMiddleware, orgAdminMiddleware, zValidator('json', ZOfficeSettings), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const data = await updateOfficeSettings(orgId, c.req.valid('json'));

      return c.json({ success: true as const, data });
    } catch (error) {
      return handleError(c, error, 'Failed to update MP Office settings');
    }
  })
  .get('/overview', authMiddleware, orgMemberMiddleware, async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const user = c.get('user')!;
      const data = await getOfficeOverview(orgId, user.id);

      return c.json({ success: true as const, data });
    } catch (error) {
      return handleError(c, error, 'Failed to load MP Office');
    }
  })
  .get('/colleagues', authMiddleware, orgMemberMiddleware, async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const user = c.get('user')!;
      const data = await getOfficeColleagues(orgId, user.id);

      return c.json({ success: true as const, data });
    } catch (error) {
      return handleError(c, error, 'Failed to load colleagues');
    }
  })
  .get('/history', authMiddleware, orgMemberMiddleware, zValidator('query', ZOfficeHistoryQuery), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const user = c.get('user')!;
      const { limit } = c.req.valid('query');
      const data = await getOfficeHistory(orgId, user.id, limit);

      return c.json({ success: true as const, data });
    } catch (error) {
      return handleError(c, error, 'Failed to load MP Office history');
    }
  })
  .put('/preferences', authMiddleware, orgMemberMiddleware, zValidator('json', ZOfficePreferences), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const user = c.get('user')!;
      const data = await updateOfficePreferences(orgId, user.id, c.req.valid('json'));

      return c.json({ success: true as const, data });
    } catch (error) {
      return handleError(c, error, 'Failed to update MP Office preferences');
    }
  })
  .post('/level-up/acknowledge', authMiddleware, orgMemberMiddleware, async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const user = c.get('user')!;
      const data = await acknowledgeOfficeLevelUp(orgId, user.id);

      return c.json({ success: true as const, data });
    } catch (error) {
      return handleError(c, error, 'Failed to acknowledge level-up');
    }
  })
  .get('/shop', authMiddleware, orgMemberMiddleware, async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const user = c.get('user')!;
      const data = await listOfficeShop(orgId, user.id);

      return c.json({ success: true as const, data });
    } catch (error) {
      return handleError(c, error, 'Failed to load MP Shop');
    }
  })
  .post('/shop/purchases', authMiddleware, orgMemberMiddleware, zValidator('json', ZOfficePurchase), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const user = c.get('user')!;
      const data = await purchaseOfficeItem(orgId, user.id, c.req.valid('json'));

      return c.json({ success: true as const, data });
    } catch (error) {
      return handleError(c, error, 'Failed to buy item');
    }
  })
  .post('/inventory/seen', authMiddleware, orgMemberMiddleware, async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const user = c.get('user')!;
      const data = await markOfficeInventoryAsSeen(orgId, user.id);

      return c.json({ success: true as const, data });
    } catch (error) {
      return handleError(c, error, 'Failed to update inventory');
    }
  })
  .put('/workspace', authMiddleware, orgMemberMiddleware, zValidator('json', ZOfficeLayoutUpdate), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const user = c.get('user')!;
      const data = await saveOfficeLayout(orgId, user.id, c.req.valid('json'));

      return c.json({ success: true as const, data });
    } catch (error) {
      return handleError(c, error, 'Failed to save layout');
    }
  });
