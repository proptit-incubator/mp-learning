import {
  ZJobApplicationCreate,
  ZJobApplicationParam,
  ZJobApplicationStatusUpdate,
  ZJobPostingCreate,
  ZJobPostingParam,
  ZJobPostingQuery,
  ZJobPostingUpdate
} from '@cio/utils/validation/job-postings';

import { Hono } from '@api/utils/hono';
import { authMiddleware } from '@api/middlewares/auth';
import { handleError } from '@api/utils/errors';
import { orgMemberMiddleware } from '@api/middlewares/org-member';
import { zValidator } from '@hono/zod-validator';
import { assertJobRoleAssigner } from '@api/services/skills/access';
import {
  applyToPosting,
  getPostingForProfile,
  listOpenPostingsForProfile,
  withdrawFromPosting
} from '@api/services/job-postings/browse';
import {
  createJobPosting,
  editJobPosting,
  getPostingApplications,
  listManagedJobPostings,
  removeJobPosting,
  reviewJobApplication
} from '@api/services/job-postings/manage';

export const jobPostingsRouter = new Hono()
  .use('*', authMiddleware, orgMemberMiddleware)
  .get('/', async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const postings = await listOpenPostingsForProfile(orgId, c.get('user')!.id);

      return c.json({ success: true, data: postings }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to list job postings');
    }
  })
  .get('/manage', zValidator('query', ZJobPostingQuery), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      await assertJobRoleAssigner(orgId, c.get('user')!.id);
      const postings = await listManagedJobPostings(orgId, c.req.valid('query'));

      return c.json({ success: true, data: postings }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to list job postings');
    }
  })
  .post('/', zValidator('json', ZJobPostingCreate), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const user = c.get('user')!;
      await assertJobRoleAssigner(orgId, user.id);
      const posting = await createJobPosting(orgId, user.id, c.req.valid('json'));

      return c.json({ success: true, data: posting }, 201);
    } catch (error) {
      return handleError(c, error, 'Failed to create job posting');
    }
  })
  .get('/:postingId', zValidator('param', ZJobPostingParam), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const posting = await getPostingForProfile(orgId, c.get('user')!.id, c.req.valid('param').postingId);

      return c.json({ success: true, data: posting }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to get job posting');
    }
  })
  .put('/:postingId', zValidator('param', ZJobPostingParam), zValidator('json', ZJobPostingUpdate), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      await assertJobRoleAssigner(orgId, c.get('user')!.id);
      const posting = await editJobPosting(orgId, c.req.valid('param').postingId, c.req.valid('json'));

      return c.json({ success: true, data: posting }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to update job posting');
    }
  })
  .delete('/:postingId', zValidator('param', ZJobPostingParam), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      await assertJobRoleAssigner(orgId, c.get('user')!.id);
      const deleted = await removeJobPosting(orgId, c.req.valid('param').postingId);

      return c.json({ success: true, data: deleted }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to delete job posting');
    }
  })
  .post(
    '/:postingId/apply',
    zValidator('param', ZJobPostingParam),
    zValidator('json', ZJobApplicationCreate),
    async (c) => {
      try {
        const orgId = c.req.header('cio-org-id')!;
        const application = await applyToPosting(
          orgId,
          c.get('user')!.id,
          c.req.valid('param').postingId,
          c.req.valid('json')
        );

        return c.json({ success: true, data: application }, 201);
      } catch (error) {
        return handleError(c, error, 'Failed to apply to job posting');
      }
    }
  )
  .post('/:postingId/withdraw', zValidator('param', ZJobPostingParam), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const application = await withdrawFromPosting(orgId, c.get('user')!.id, c.req.valid('param').postingId);

      return c.json({ success: true, data: application }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to withdraw job application');
    }
  })
  .get('/:postingId/applications', zValidator('param', ZJobPostingParam), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      await assertJobRoleAssigner(orgId, c.get('user')!.id);
      const result = await getPostingApplications(orgId, c.req.valid('param').postingId);

      return c.json({ success: true, data: result }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to list job applications');
    }
  })
  .put(
    '/:postingId/applications/:applicationId',
    zValidator('param', ZJobApplicationParam),
    zValidator('json', ZJobApplicationStatusUpdate),
    async (c) => {
      try {
        const orgId = c.req.header('cio-org-id')!;
        const user = c.get('user')!;
        await assertJobRoleAssigner(orgId, user.id);
        const { postingId, applicationId } = c.req.valid('param');
        const application = await reviewJobApplication(orgId, user.id, postingId, applicationId, c.req.valid('json'));

        return c.json({ success: true, data: application }, 200);
      } catch (error) {
        return handleError(c, error, 'Failed to update job application');
      }
    }
  );
