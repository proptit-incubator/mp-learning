import {
  ZMyPracticeAssignmentsQuery,
  ZPracticeAssignmentCreate,
  ZPracticeAssignmentParam,
  ZPracticeAssignmentUpdate,
  ZPracticeFollowUpQuery
} from '@cio/utils/validation/practice';

import { Hono } from '@api/utils/hono';
import { authMiddleware } from '@api/middlewares/auth';
import { handleError } from '@api/utils/errors';
import { orgMemberMiddleware } from '@api/middlewares/org-member';
import { zValidator } from '@hono/zod-validator';
import {
  assignPractice,
  cancelPracticeAssignment,
  editTeamPracticeAssignment,
  getTeamPracticeFollowUp
} from '@api/services/practice/assignment';
import { getMyPracticeAssignments, getPracticeHome } from '@api/services/practice/home';

export const practiceHomeRouter = new Hono()
  .use('*', authMiddleware, orgMemberMiddleware)
  .get('/', async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const home = await getPracticeHome(orgId, c.get('user')!.id);

      return c.json({ success: true, data: home }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to load practice home');
    }
  })
  .get('/assignments/mine', zValidator('query', ZMyPracticeAssignmentsQuery), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const assignments = await getMyPracticeAssignments(orgId, c.get('user')!.id, c.req.valid('query').limit);

      return c.json({ success: true, data: assignments }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to load own practice assignments');
    }
  })
  .post('/assignments', zValidator('json', ZPracticeAssignmentCreate), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const viewer = { userId: c.get('user')!.id, orgRoles: c.get('orgRoles') };
      const result = await assignPractice(orgId, viewer, c.req.valid('json'));

      return c.json({ success: true, data: result }, 201);
    } catch (error) {
      return handleError(c, error, 'Failed to assign practice');
    }
  })
  .get('/assignments/follow-up', zValidator('query', ZPracticeFollowUpQuery), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const result = await getTeamPracticeFollowUp(orgId, c.get('user')!.id, c.req.valid('query'));

      return c.json({ success: true, data: result }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to load team practice follow-up');
    }
  })
  .patch(
    '/assignments/:assignmentId',
    zValidator('param', ZPracticeAssignmentParam),
    zValidator('json', ZPracticeAssignmentUpdate),
    async (c) => {
      try {
        const orgId = c.req.header('cio-org-id')!;
        const result = await editTeamPracticeAssignment(
          orgId,
          c.get('user')!.id,
          c.req.valid('param').assignmentId,
          c.req.valid('json')
        );

        return c.json({ success: true, data: result }, 200);
      } catch (error) {
        return handleError(c, error, 'Failed to update practice assignment');
      }
    }
  )
  .delete('/assignments/:assignmentId', zValidator('param', ZPracticeAssignmentParam), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const viewer = { userId: c.get('user')!.id, orgRoles: c.get('orgRoles') };
      const result = await cancelPracticeAssignment(orgId, viewer, c.req.valid('param').assignmentId);

      return c.json({ success: true, data: result }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to cancel practice assignment');
    }
  });
