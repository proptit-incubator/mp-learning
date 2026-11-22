import { ZPracticeAssignmentCreate, ZPracticeAssignmentParam } from '@cio/utils/validation/practice';

import { Hono } from '@api/utils/hono';
import { authMiddleware } from '@api/middlewares/auth';
import { handleError } from '@api/utils/errors';
import { orgMemberMiddleware } from '@api/middlewares/org-member';
import { zValidator } from '@hono/zod-validator';
import { assignPractice, cancelPracticeAssignment } from '@api/services/practice/assignment';
import { getPracticeHome } from '@api/services/practice/home';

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
