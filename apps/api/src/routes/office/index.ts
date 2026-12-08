import { zValidator } from '@hono/zod-validator';

import {
  ZOfficeFeedPreferences,
  ZOfficeHistoryQuery,
  ZOfficeKudos,
  ZOfficeLayoutUpdate,
  ZOfficeLiveQuery,
  ZOfficePreferences,
  ZOfficePurchase,
  ZOfficeReviewAnswer,
  ZOfficeSettings,
  ZOfficeStreakFreezePurchase
} from '@cio/utils/validation/office';

import { authMiddleware } from '@api/middlewares/auth';
import { orgAdminMiddleware } from '@api/middlewares/org-admin';
import { orgMemberMiddleware } from '@api/middlewares/org-member';
import { trustedSocketOriginMiddleware } from '@api/middlewares/trusted-socket-origin';
import { getOfficeAdminReport, retryFailedOfficeEvents } from '@api/services/office/admin';
import { getOfficeDiscover } from '@api/services/office/discover';
import { getOfficePassport } from '@api/services/office/passport';
import { buyOfficeStreakFreeze } from '@api/services/office/streak';
import {
  getOfficeFeed,
  giveOfficeKudos,
  markOfficeKudosAsSeen,
  takeBackOfficeKudos,
  updateOfficeFeedPreferences
} from '@api/services/office/feed';
import { answerOfficeReview, getOfficeReview } from '@api/services/office/review';
import { getOfficeColleagues } from '@api/services/office/colleagues';
import { resolveOfficeLiveIdentity } from '@api/services/office/live';
import { joinOfficeLive, type OfficeLiveSession } from '@api/services/office/live-hub';
import {
  acknowledgeOfficeLevelUp,
  getOfficeHistory,
  getOfficeOverview,
  markOfficeInventoryAsSeen,
  updateOfficePreferences
} from '@api/services/office/overview';
import { getOfficeSettings, updateOfficeSettings } from '@api/services/office/settings';
import { listOfficeShop, purchaseOfficeItem } from '@api/services/office/shop';
import { getOfficeToday } from '@api/services/office/today';
import { saveOfficeLayout } from '@api/services/office/workspace';
import { AppError, ErrorCodes, handleError } from '@api/utils/errors';
import { Hono } from '@api/utils/hono';
import { upgradeWebSocket } from '@api/utils/websocket';

const LIVE_REFUSED_CLOSE_CODE = 4000;

/**
 * MP Office: every learner route acts on the signed-in person only and none takes a profile id from the client.
 * Two routes involve other people, both limited to the caller's organization: `/colleagues` is read-only, and
 * `/live` is the WebSocket of the shared office, which checks membership itself because a browser cannot send the
 * organization header on a WebSocket handshake.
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
  .get('/admin/report', authMiddleware, orgAdminMiddleware, async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const data = await getOfficeAdminReport(orgId);

      return c.json({ success: true as const, data });
    } catch (error) {
      return handleError(c, error, 'Failed to load the MP Office report');
    }
  })
  .post('/admin/events/retry', authMiddleware, orgAdminMiddleware, async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const data = await retryFailedOfficeEvents(orgId);

      return c.json({ success: true as const, data });
    } catch (error) {
      return handleError(c, error, 'Failed to retry MP Office events');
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
  .get('/today', authMiddleware, orgMemberMiddleware, async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const user = c.get('user')!;
      const data = await getOfficeToday(orgId, user.id);

      return c.json({ success: true as const, data });
    } catch (error) {
      return handleError(c, error, 'Failed to load today in MP Office');
    }
  })
  .get('/review', authMiddleware, orgMemberMiddleware, async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const user = c.get('user')!;
      const data = await getOfficeReview(orgId, user.id);

      return c.json({ success: true as const, data });
    } catch (error) {
      return handleError(c, error, 'Failed to load the quick review');
    }
  })
  .post('/review/answers', authMiddleware, orgMemberMiddleware, zValidator('json', ZOfficeReviewAnswer), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const user = c.get('user')!;
      const data = await answerOfficeReview(orgId, user.id, c.req.valid('json'));

      return c.json({ success: true as const, data });
    } catch (error) {
      return handleError(c, error, 'Failed to check the answer');
    }
  })
  .get('/feed', authMiddleware, orgMemberMiddleware, async (c) => {
    try {
      const data = await getOfficeFeed(c.req.header('cio-org-id')!, c.get('user')!.id);

      return c.json({ success: true as const, data });
    } catch (error) {
      return handleError(c, error, 'Failed to load the office feed');
    }
  })
  .post('/feed/kudos', authMiddleware, orgMemberMiddleware, zValidator('json', ZOfficeKudos), async (c) => {
    try {
      const data = await giveOfficeKudos(c.req.header('cio-org-id')!, c.get('user')!.id, c.req.valid('json'));

      return c.json({ success: true as const, data });
    } catch (error) {
      return handleError(c, error, 'Failed to give kudos');
    }
  })
  .post(
    '/feed/kudos/remove',
    authMiddleware,
    orgMemberMiddleware,
    zValidator('json', ZOfficeKudos.pick({ itemKey: true })),
    async (c) => {
      try {
        const { itemKey } = c.req.valid('json');
        const data = await takeBackOfficeKudos(c.req.header('cio-org-id')!, c.get('user')!.id, itemKey);

        return c.json({ success: true as const, data });
      } catch (error) {
        return handleError(c, error, 'Failed to take back kudos');
      }
    }
  )
  .post('/feed/seen', authMiddleware, orgMemberMiddleware, async (c) => {
    try {
      const data = await markOfficeKudosAsSeen(c.req.header('cio-org-id')!, c.get('user')!.id);

      return c.json({ success: true as const, data });
    } catch (error) {
      return handleError(c, error, 'Failed to update kudos');
    }
  })
  .put(
    '/feed/preferences',
    authMiddleware,
    orgMemberMiddleware,
    zValidator('json', ZOfficeFeedPreferences),
    async (c) => {
      try {
        const data = await updateOfficeFeedPreferences(
          c.req.header('cio-org-id')!,
          c.get('user')!.id,
          c.req.valid('json')
        );

        return c.json({ success: true as const, data });
      } catch (error) {
        return handleError(c, error, 'Failed to update feed preferences');
      }
    }
  )
  .post(
    '/streak/freezes',
    authMiddleware,
    orgMemberMiddleware,
    zValidator('json', ZOfficeStreakFreezePurchase),
    async (c) => {
      try {
        const data = await buyOfficeStreakFreeze(c.req.header('cio-org-id')!, c.get('user')!.id, c.req.valid('json'));

        return c.json({ success: true as const, data });
      } catch (error) {
        return handleError(c, error, 'Failed to buy a streak freeze');
      }
    }
  )
  .get('/discover', authMiddleware, orgMemberMiddleware, async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const user = c.get('user')!;
      const data = await getOfficeDiscover(orgId, user.id);

      return c.json({ success: true as const, data });
    } catch (error) {
      return handleError(c, error, 'Failed to load learning picks');
    }
  })
  .get('/passport', authMiddleware, orgMemberMiddleware, async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const user = c.get('user')!;
      const data = await getOfficePassport(orgId, user.id);

      return c.json({ success: true as const, data });
    } catch (error) {
      return handleError(c, error, 'Failed to load the skill passport');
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
  .get(
    '/live',
    authMiddleware,
    trustedSocketOriginMiddleware,
    zValidator('query', ZOfficeLiveQuery),
    upgradeWebSocket(async (c) => {
      const user = c.get('user')!;
      const organizationId = c.req.query('organizationId')!;

      try {
        const identity = await resolveOfficeLiveIdentity(organizationId, user.id);
        let session: OfficeLiveSession | null = null;

        return {
          onOpen: (_event, socket) => {
            session = joinOfficeLive(organizationId, identity, socket);
          },
          onMessage: (event) => {
            if (typeof event.data === 'string') session?.handle(event.data);
          },
          onClose: () => session?.close(),
          onError: () => session?.close()
        };
      } catch (error) {
        const refusalCode = error instanceof AppError ? error.code : ErrorCodes.INTERNAL_ERROR;
        if (!(error instanceof AppError)) console.error('office live refused:', error);

        return {
          onOpen: (_event, socket) => socket.close(LIVE_REFUSED_CLOSE_CODE, refusalCode)
        };
      }
    })
  )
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
