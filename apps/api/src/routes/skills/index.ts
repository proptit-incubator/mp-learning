import * as z from 'zod';
import {
  ZCourseSkillsParam,
  ZCourseSkillsUpdate,
  ZJobRoleCreate,
  ZJobRoleEmployeesUpdate,
  ZJobRoleParam,
  ZJobRoleUpdate,
  ZPersonalSkillPlanTargetDate,
  ZSkillCreate,
  ZSkillAssessmentHistoryQuery,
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
  draftSkillDescriptors,
  listOrganizationSkills,
  updateOrganizationSkill
} from '@api/services/skills/library';
import { getSkillProfile, getTeamSkills, rateSkill } from '@api/services/skills/profile';
import { getMySkillAssessmentHistory } from '@api/services/skills/assessment-history';
import {
  getPersonalSkillPlan,
  setPersonalSkillPlanItem,
  setPersonalSkillPlanTargetDate
} from '@api/services/skills/personal-plan';
import {
  createOrganizationJobRole,
  deleteOrganizationJobRole,
  getOrganizationJobRole,
  listOrganizationJobRoles,
  setJobRoleEmployees,
  updateOrganizationJobRole
} from '@api/services/skills/roles';

const ZSkillListQuery = z.object({
  includeArchived: z.enum(['true', 'false']).optional()
});

export const skillsRouter = new Hono()
  .use('*', authMiddleware, orgMemberMiddleware)
  .get('/', zValidator('query', ZSkillListQuery), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const { includeArchived } = c.req.valid('query');
      if (includeArchived === 'true') await assertSkillManager(orgId, c.get('user')!.id);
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
      await assertSkillManager(orgId, c.get('user')!.id);
      const draft = await draftSkillDescriptors(orgId, c.req.valid('json'));

      return c.json({ success: true, data: draft }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to draft skill');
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
  .get('/plan/me', async (c) => {
    try {
      const plan = await getPersonalSkillPlan(c.req.header('cio-org-id')!, c.get('user')!.id);

      return c.json({ success: true, data: plan }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to get personal skill plan');
    }
  })
  .put('/plan/me/:skillId', zValidator('param', ZSkillParam), async (c) => {
    try {
      const plan = await setPersonalSkillPlanItem(
        c.req.header('cio-org-id')!,
        c.get('user')!.id,
        c.req.valid('param').skillId,
        true
      );

      return c.json({ success: true, data: plan }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to add skill to personal plan');
    }
  })
  .delete('/plan/me/:skillId', zValidator('param', ZSkillParam), async (c) => {
    try {
      const plan = await setPersonalSkillPlanItem(
        c.req.header('cio-org-id')!,
        c.get('user')!.id,
        c.req.valid('param').skillId,
        false
      );

      return c.json({ success: true, data: plan }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to remove skill from personal plan');
    }
  })
  .patch(
    '/plan/me/:skillId',
    zValidator('param', ZSkillParam),
    zValidator('json', ZPersonalSkillPlanTargetDate),
    async (c) => {
      try {
        const plan = await setPersonalSkillPlanTargetDate(
          c.req.header('cio-org-id')!,
          c.get('user')!.id,
          c.req.valid('param').skillId,
          c.req.valid('json').targetDate
        );

        return c.json({ success: true, data: plan }, 200);
      } catch (error) {
        return handleError(c, error, 'Failed to update personal skill target date');
      }
    }
  )
  .get('/history/me', zValidator('query', ZSkillAssessmentHistoryQuery), async (c) => {
    try {
      const history = await getMySkillAssessmentHistory(
        c.req.header('cio-org-id')!,
        c.get('user')!.id,
        c.req.valid('query')
      );

      return c.json({ success: true, data: history }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to get skill assessment history');
    }
  })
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
