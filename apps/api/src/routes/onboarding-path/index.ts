import {
  ZOnboardingPathAnalyticsQuery,
  ZOnboardingPathCreate,
  ZOnboardingPathMembersUpdate,
  ZOnboardingPathParam,
  ZOnboardingPathStructure,
  ZOnboardingPathUpdate
} from '@cio/utils/validation/onboarding-path';

import { Hono } from '@api/utils/hono';
import { authMiddleware } from '@api/middlewares/auth';
import { handleError } from '@api/utils/errors';
import { orgMemberMiddleware } from '@api/middlewares/org-member';
import { zValidator } from '@hono/zod-validator';
import {
  exploreOnboardingPaths,
  getMyOnboardingPath,
  joinOnboardingPath,
  leaveOnboardingPath,
  listMyOnboardingPaths
} from '@api/services/onboarding-path/learner';
import { listOnboardingPathMemberProgress, updateOnboardingPathMembers } from '@api/services/onboarding-path/members';
import { getOnboardingPathReport, getOnboardingPathsAnalytics } from '@api/services/onboarding-path/report';
import {
  createOnboardingPath,
  deleteOrganizationOnboardingPath,
  getOnboardingPathDetail,
  listOrganizationOnboardingPaths,
  saveOnboardingPathStructure,
  updateOrganizationOnboardingPath
} from '@api/services/onboarding-path/paths';

export const onboardingPathRouter = new Hono()
  .use('*', authMiddleware, orgMemberMiddleware)
  .get('/', async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const paths = await listOrganizationOnboardingPaths(orgId, c.get('user')!.id);

      return c.json({ success: true, data: paths }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to list onboarding paths');
    }
  })
  .post('/', zValidator('json', ZOnboardingPathCreate), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const path = await createOnboardingPath(orgId, c.get('user')!.id, c.req.valid('json'));

      return c.json({ success: true, data: path }, 201);
    } catch (error) {
      return handleError(c, error, 'Failed to create onboarding path');
    }
  })
  .get('/analytics', zValidator('query', ZOnboardingPathAnalyticsQuery), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const { departmentId } = c.req.valid('query');
      const analytics = await getOnboardingPathsAnalytics(orgId, c.get('user')!.id, departmentId);
      c.header('Cache-Control', 'private, no-store');

      return c.json({ success: true, data: analytics }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to load learning path analytics');
    }
  })
  .get('/me', async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const paths = await listMyOnboardingPaths(orgId, c.get('user')!.id);

      return c.json({ success: true, data: paths }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to list my onboarding paths');
    }
  })
  .get('/explore', async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const paths = await exploreOnboardingPaths(orgId, c.get('user')!.id);

      return c.json({ success: true, data: paths }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to list open learning paths');
    }
  })
  .post('/me/:pathId/join', zValidator('param', ZOnboardingPathParam), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const path = await joinOnboardingPath(orgId, c.get('user')!.id, c.req.valid('param').pathId);

      return c.json({ success: true, data: path }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to join the learning path');
    }
  })
  .delete('/me/:pathId', zValidator('param', ZOnboardingPathParam), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const result = await leaveOnboardingPath(orgId, c.get('user')!.id, c.req.valid('param').pathId);

      return c.json({ success: true, data: result }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to leave the learning path');
    }
  })
  .get('/me/:pathId', zValidator('param', ZOnboardingPathParam), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const path = await getMyOnboardingPath(orgId, c.get('user')!.id, c.req.valid('param').pathId);

      return c.json({ success: true, data: path }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to get my onboarding path');
    }
  })
  .get('/:pathId', zValidator('param', ZOnboardingPathParam), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const path = await getOnboardingPathDetail(orgId, c.get('user')!.id, c.req.valid('param').pathId);

      return c.json({ success: true, data: path }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to get onboarding path');
    }
  })
  .put('/:pathId', zValidator('param', ZOnboardingPathParam), zValidator('json', ZOnboardingPathUpdate), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const path = await updateOrganizationOnboardingPath(
        orgId,
        c.get('user')!.id,
        c.req.valid('param').pathId,
        c.req.valid('json')
      );

      return c.json({ success: true, data: path }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to update onboarding path');
    }
  })
  .delete('/:pathId', zValidator('param', ZOnboardingPathParam), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const deleted = await deleteOrganizationOnboardingPath(orgId, c.get('user')!.id, c.req.valid('param').pathId);

      return c.json({ success: true, data: deleted }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to delete onboarding path');
    }
  })
  .put(
    '/:pathId/structure',
    zValidator('param', ZOnboardingPathParam),
    zValidator('json', ZOnboardingPathStructure),
    async (c) => {
      try {
        const orgId = c.req.header('cio-org-id')!;
        const path = await saveOnboardingPathStructure(
          orgId,
          c.get('user')!.id,
          c.req.valid('param').pathId,
          c.req.valid('json')
        );

        return c.json({ success: true, data: path }, 200);
      } catch (error) {
        return handleError(c, error, 'Failed to save onboarding path structure');
      }
    }
  )
  .get('/:pathId/report', zValidator('param', ZOnboardingPathParam), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const report = await getOnboardingPathReport(orgId, c.get('user')!.id, c.req.valid('param').pathId);
      c.header('Cache-Control', 'private, no-store');

      return c.json({ success: true, data: report }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to load learning path report');
    }
  })
  .get('/:pathId/members', zValidator('param', ZOnboardingPathParam), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const members = await listOnboardingPathMemberProgress(orgId, c.get('user')!.id, c.req.valid('param').pathId);

      return c.json({ success: true, data: members }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to list onboarding path members');
    }
  })
  .put(
    '/:pathId/members',
    zValidator('param', ZOnboardingPathParam),
    zValidator('json', ZOnboardingPathMembersUpdate),
    async (c) => {
      try {
        const orgId = c.req.header('cio-org-id')!;
        const result = await updateOnboardingPathMembers(
          orgId,
          c.get('user')!.id,
          c.req.valid('param').pathId,
          c.req.valid('json')
        );

        return c.json({ success: true, data: result }, 200);
      } catch (error) {
        return handleError(c, error, 'Failed to update onboarding path members');
      }
    }
  );
