import * as z from 'zod';
import {
  ZCourseSkillsParam,
  ZCourseSkillsUpdate,
  ZJobRoleCreate,
  ZJobRoleEmployeesUpdate,
  ZJobRoleParam,
  ZJobRoleUpdate,
  ZMyJobRoleUpdate,
  ZSkillCategoryOrder,
  ZSkillCategoryParam,
  ZSkillCategoryUpsert,
  ZSkillCreate,
  ZSkillDraftRequest,
  ZSkillParam,
  ZSkillProfileParam,
  ZSkillRatingCreate,
  ZSkillTeamQuery,
  ZSkillUpdate
} from '@cio/utils/validation/skills';

import { Hono } from '@api/utils/hono';
import { authMiddleware } from '@api/middlewares/auth';
import { aiEnabledMiddleware } from '@api/middlewares/ai-enabled';
import { handleError } from '@api/utils/errors';
import { orgMemberMiddleware } from '@api/middlewares/org-member';
import { zValidator } from '@hono/zod-validator';
import { assertJobRoleAssigner, assertSkillManager } from '@api/services/skills/access';
import { getCourseSkills, setCourseSkills } from '@api/services/skills/content';
import {
  createOrganizationSkill,
  createOrganizationSkillCategory,
  deleteOrganizationSkillCategory,
  draftSkillDescriptors,
  listOrganizationSkillCategories,
  listOrganizationSkillCourses,
  listOrganizationSkills,
  renameOrganizationSkillCategory,
  reorderOrganizationSkillCategories,
  updateOrganizationSkill
} from '@api/services/skills/library';
import { getRoleJourney } from '@api/services/skills/journey';
import { skillExercisesRouter } from './exercises';
import { getSkillProfile, getTeamSkills, rateSkill } from '@api/services/skills/profile';
import {
  createOrganizationJobRole,
  deleteOrganizationJobRole,
  getOrganizationJobRole,
  listOrganizationJobRoles,
  setJobRoleEmployees,
  setMyJobRole,
  updateOrganizationJobRole
} from '@api/services/skills/roles';

const ZSkillListQuery = z.object({
  includeArchived: z.enum(['true', 'false']).optional()
});

export const skillsRouter = new Hono()
  .use('*', authMiddleware, orgMemberMiddleware)
  .route('/', skillExercisesRouter)
  .get('/', zValidator('query', ZSkillListQuery), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const { includeArchived } = c.req.valid('query');
      const skills = await listOrganizationSkills(orgId, includeArchived === 'true');

      return c.json({ success: true, data: skills }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to list skills');
    }
  })
  .post('/', zValidator('json', ZSkillCreate), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const user = c.get('user')!;
      await assertSkillManager(orgId, user.id);
      const skill = await createOrganizationSkill(orgId, user.id, c.req.valid('json'));

      return c.json({ success: true, data: skill }, 201);
    } catch (error) {
      return handleError(c, error, 'Failed to create skill');
    }
  })
  .post('/draft', aiEnabledMiddleware, zValidator('json', ZSkillDraftRequest), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const userId = c.get('user')!.id;
      await assertSkillManager(orgId, userId);
      const draft = await draftSkillDescriptors(orgId, userId, c.req.valid('json'));

      return c.json({ success: true, data: draft }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to draft skill');
    }
  })
  .get('/categories', async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const categories = await listOrganizationSkillCategories(orgId);

      return c.json({ success: true, data: categories }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to list skill categories');
    }
  })
  .post('/categories', zValidator('json', ZSkillCategoryUpsert), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      await assertSkillManager(orgId, c.get('user')!.id);
      const category = await createOrganizationSkillCategory(orgId, c.req.valid('json'));

      return c.json({ success: true, data: category }, 201);
    } catch (error) {
      return handleError(c, error, 'Failed to create skill category');
    }
  })
  .put('/categories/order', zValidator('json', ZSkillCategoryOrder), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      await assertSkillManager(orgId, c.get('user')!.id);
      const categories = await reorderOrganizationSkillCategories(orgId, c.req.valid('json'));

      return c.json({ success: true, data: categories }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to reorder skill categories');
    }
  })
  .put(
    '/categories/:categoryId',
    zValidator('param', ZSkillCategoryParam),
    zValidator('json', ZSkillCategoryUpsert),
    async (c) => {
      try {
        const orgId = c.req.header('cio-org-id')!;
        await assertSkillManager(orgId, c.get('user')!.id);
        const category = await renameOrganizationSkillCategory(
          orgId,
          c.req.valid('param').categoryId,
          c.req.valid('json')
        );

        return c.json({ success: true, data: category }, 200);
      } catch (error) {
        return handleError(c, error, 'Failed to update skill category');
      }
    }
  )
  .delete('/categories/:categoryId', zValidator('param', ZSkillCategoryParam), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      await assertSkillManager(orgId, c.get('user')!.id);
      const deleted = await deleteOrganizationSkillCategory(orgId, c.req.valid('param').categoryId);

      return c.json({ success: true, data: deleted }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to delete skill category');
    }
  })
  .get('/roles', async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const roles = await listOrganizationJobRoles(orgId);

      return c.json({ success: true, data: roles }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to list job roles');
    }
  })
  .post('/roles', zValidator('json', ZJobRoleCreate), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      await assertSkillManager(orgId, c.get('user')!.id);
      const role = await createOrganizationJobRole(orgId, c.req.valid('json'));

      return c.json({ success: true, data: role }, 201);
    } catch (error) {
      return handleError(c, error, 'Failed to create job role');
    }
  })
  .put('/roles/me', zValidator('json', ZMyJobRoleUpdate), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const target = await setMyJobRole(orgId, c.get('user')!.id, c.req.valid('json'));

      return c.json({ success: true, data: target }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to set target job role');
    }
  })
  .get('/roles/:jobRoleId', zValidator('param', ZJobRoleParam), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      await assertJobRoleAssigner(orgId, c.get('user')!.id);
      const role = await getOrganizationJobRole(orgId, c.req.valid('param').jobRoleId);

      return c.json({ success: true, data: role }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to get job role');
    }
  })
  .put('/roles/:jobRoleId', zValidator('param', ZJobRoleParam), zValidator('json', ZJobRoleUpdate), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      await assertSkillManager(orgId, c.get('user')!.id);
      const role = await updateOrganizationJobRole(orgId, c.req.valid('param').jobRoleId, c.req.valid('json'));

      return c.json({ success: true, data: role }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to update job role');
    }
  })
  .delete('/roles/:jobRoleId', zValidator('param', ZJobRoleParam), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      await assertSkillManager(orgId, c.get('user')!.id);
      const deleted = await deleteOrganizationJobRole(orgId, c.req.valid('param').jobRoleId);

      return c.json({ success: true, data: deleted }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to delete job role');
    }
  })
  .put(
    '/roles/:jobRoleId/employees',
    zValidator('param', ZJobRoleParam),
    zValidator('json', ZJobRoleEmployeesUpdate),
    async (c) => {
      try {
        const orgId = c.req.header('cio-org-id')!;
        await assertJobRoleAssigner(orgId, c.get('user')!.id);
        const result = await setJobRoleEmployees(orgId, c.req.valid('param').jobRoleId, c.req.valid('json'));

        return c.json({ success: true, data: result }, 200);
      } catch (error) {
        return handleError(c, error, 'Failed to update job role employees');
      }
    }
  )
  .get('/roles/:jobRoleId/journey', zValidator('param', ZJobRoleParam), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const journey = await getRoleJourney(orgId, c.get('user')!.id, c.req.valid('param').jobRoleId);

      return c.json({ success: true, data: journey }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to get job role journey');
    }
  })
  .get('/courses/:courseId', zValidator('param', ZCourseSkillsParam), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const skills = await getCourseSkills(orgId, c.req.valid('param').courseId);

      return c.json({ success: true, data: skills }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to get course skills');
    }
  })
  .put(
    '/courses/:courseId',
    zValidator('param', ZCourseSkillsParam),
    zValidator('json', ZCourseSkillsUpdate),
    async (c) => {
      try {
        const orgId = c.req.header('cio-org-id')!;
        await assertSkillManager(orgId, c.get('user')!.id);
        const skills = await setCourseSkills(orgId, c.req.valid('param').courseId, c.req.valid('json'));

        return c.json({ success: true, data: skills }, 200);
      } catch (error) {
        return handleError(c, error, 'Failed to update course skills');
      }
    }
  )
  .get('/profile/me', async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const user = c.get('user')!;
      const profile = await getSkillProfile(orgId, user.id, user.id);

      return c.json({ success: true, data: profile }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to get skill profile');
    }
  })
  .get('/profile/:profileId', zValidator('param', ZSkillProfileParam), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const profile = await getSkillProfile(orgId, c.get('user')!.id, c.req.valid('param').profileId);

      return c.json({ success: true, data: profile }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to get skill profile');
    }
  })
  .post('/ratings', zValidator('json', ZSkillRatingCreate), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const rating = await rateSkill(orgId, c.get('user')!.id, c.req.valid('json'));

      return c.json({ success: true, data: rating }, 201);
    } catch (error) {
      return handleError(c, error, 'Failed to save skill rating');
    }
  })
  .get('/team', zValidator('query', ZSkillTeamQuery), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const team = await getTeamSkills(orgId, c.get('user')!.id, c.req.valid('query'));

      return c.json({ success: true, data: team }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to get team skills');
    }
  })
  .get('/:skillId/courses', zValidator('param', ZSkillParam), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      await assertSkillManager(orgId, c.get('user')!.id);
      const courses = await listOrganizationSkillCourses(orgId, c.req.valid('param').skillId);

      return c.json({ success: true, data: courses }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to list skill courses');
    }
  })
  .put('/:skillId', zValidator('param', ZSkillParam), zValidator('json', ZSkillUpdate), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      await assertSkillManager(orgId, c.get('user')!.id);
      const skill = await updateOrganizationSkill(orgId, c.req.valid('param').skillId, c.req.valid('json'));

      return c.json({ success: true, data: skill }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to update skill');
    }
  });
