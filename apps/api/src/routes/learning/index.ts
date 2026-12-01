import { zValidator } from '@hono/zod-validator';

import { ZDepartmentLeaderboardQuery, ZLeaderboardQuery } from '@cio/utils/validation/learning-stats';

import { authMiddleware } from '@api/middlewares/auth';
import { orgMemberMiddleware } from '@api/middlewares/org-member';
import {
  getDepartmentLeaderboard,
  getLearningActivity,
  getLearningLeaderboard
} from '@api/services/learning-stats/learning-stats';
import { handleError } from '@api/utils/errors';
import { Hono } from '@api/utils/hono';

export const learningRouter = new Hono()
  .get('/activity', authMiddleware, orgMemberMiddleware, async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const user = c.get('user')!;
      const data = await getLearningActivity(orgId, user.id);

      return c.json({ success: true as const, data });
    } catch (error) {
      return handleError(c, error, 'Failed to load learning activity');
    }
  })
  .get('/leaderboard', authMiddleware, orgMemberMiddleware, zValidator('query', ZLeaderboardQuery), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const user = c.get('user')!;
      const { period, limit, departmentId } = c.req.valid('query');
      const data = await getLearningLeaderboard(orgId, user.id, period, limit, departmentId ?? null);

      return c.json({ success: true as const, data });
    } catch (error) {
      return handleError(c, error, 'Failed to load the learning leaderboard');
    }
  })
  .get(
    '/leaderboard/departments',
    authMiddleware,
    orgMemberMiddleware,
    zValidator('query', ZDepartmentLeaderboardQuery),
    async (c) => {
      try {
        const orgId = c.req.header('cio-org-id')!;
        const user = c.get('user')!;
        const { period } = c.req.valid('query');
        const data = await getDepartmentLeaderboard(orgId, user.id, period);

        return c.json({ success: true as const, data });
      } catch (error) {
        return handleError(c, error, 'Failed to load the department leaderboard');
      }
    }
  );
