import {
  ZSkillExerciseAttemptCreate,
  ZSkillExerciseCreate,
  ZSkillExerciseDraftRequest,
  ZSkillExerciseParam,
  ZSkillExerciseUpdate,
  ZSkillParam
} from '@cio/utils/validation/skills';

import { Hono } from '@api/utils/hono';
import { aiEnabledMiddleware } from '@api/middlewares/ai-enabled';
import { handleError } from '@api/utils/errors';
import { zValidator } from '@hono/zod-validator';
import { assertSkillManager } from '@api/services/skills/access';
import { getSkillDetail } from '@api/services/skills/detail';
import {
  createManagedSkillExercise,
  deleteManagedSkillExercise,
  draftSkillExerciseQuestions,
  getManagedSkillExercise,
  getMySkillExerciseAttempts,
  listManagedSkillExercises,
  submitSkillExerciseAttempt,
  updateManagedSkillExercise
} from '@api/services/skills/exercises';

/** Skill exercises and the learner's skill detail. Mounted inside `skillsRouter`, which authenticates the caller. */
export const skillExercisesRouter = new Hono()
  .get('/:skillId/detail', zValidator('param', ZSkillParam), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const detail = await getSkillDetail(orgId, c.get('user')!.id, c.req.valid('param').skillId);

      return c.json({ success: true, data: detail }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to get skill detail');
    }
  })
  .get('/:skillId/exercises', zValidator('param', ZSkillParam), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      await assertSkillManager(orgId, c.get('user')!.id);
      const exercises = await listManagedSkillExercises(orgId, c.req.valid('param').skillId);

      return c.json({ success: true, data: exercises }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to list skill exercises');
    }
  })
  .post(
    '/:skillId/exercises',
    zValidator('param', ZSkillParam),
    zValidator('json', ZSkillExerciseCreate),
    async (c) => {
      try {
        const orgId = c.req.header('cio-org-id')!;
        const user = c.get('user')!;
        await assertSkillManager(orgId, user.id);
        const exercise = await createManagedSkillExercise(
          orgId,
          user.id,
          c.req.valid('param').skillId,
          c.req.valid('json')
        );

        return c.json({ success: true, data: exercise }, 201);
      } catch (error) {
        return handleError(c, error, 'Failed to create skill exercise');
      }
    }
  )
  .post(
    '/:skillId/exercises/draft',
    aiEnabledMiddleware,
    zValidator('param', ZSkillParam),
    zValidator('json', ZSkillExerciseDraftRequest),
    async (c) => {
      try {
        const orgId = c.req.header('cio-org-id')!;
        await assertSkillManager(orgId, c.get('user')!.id);
        const questions = await draftSkillExerciseQuestions(orgId, c.req.valid('param').skillId, c.req.valid('json'));

        return c.json({ success: true, data: questions }, 200);
      } catch (error) {
        return handleError(c, error, 'Failed to draft skill exercise');
      }
    }
  )
  .get('/exercises/:exerciseId', zValidator('param', ZSkillExerciseParam), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      await assertSkillManager(orgId, c.get('user')!.id);
      const exercise = await getManagedSkillExercise(orgId, c.req.valid('param').exerciseId);

      return c.json({ success: true, data: exercise }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to get skill exercise');
    }
  })
  .put(
    '/exercises/:exerciseId',
    zValidator('param', ZSkillExerciseParam),
    zValidator('json', ZSkillExerciseUpdate),
    async (c) => {
      try {
        const orgId = c.req.header('cio-org-id')!;
        await assertSkillManager(orgId, c.get('user')!.id);
        const exercise = await updateManagedSkillExercise(orgId, c.req.valid('param').exerciseId, c.req.valid('json'));

        return c.json({ success: true, data: exercise }, 200);
      } catch (error) {
        return handleError(c, error, 'Failed to update skill exercise');
      }
    }
  )
  .delete('/exercises/:exerciseId', zValidator('param', ZSkillExerciseParam), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      await assertSkillManager(orgId, c.get('user')!.id);
      const deleted = await deleteManagedSkillExercise(orgId, c.req.valid('param').exerciseId);

      return c.json({ success: true, data: deleted }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to delete skill exercise');
    }
  })
  .get('/exercises/:exerciseId/attempts/me', zValidator('param', ZSkillExerciseParam), async (c) => {
    try {
      const orgId = c.req.header('cio-org-id')!;
      const result = await getMySkillExerciseAttempts(orgId, c.get('user')!.id, c.req.valid('param').exerciseId);

      return c.json({ success: true, data: result }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to get skill exercise attempts');
    }
  })
  .post(
    '/exercises/:exerciseId/attempts',
    zValidator('param', ZSkillExerciseParam),
    zValidator('json', ZSkillExerciseAttemptCreate),
    async (c) => {
      try {
        const orgId = c.req.header('cio-org-id')!;
        const attempt = await submitSkillExerciseAttempt(
          orgId,
          c.get('user')!.id,
          c.req.valid('param').exerciseId,
          c.req.valid('json').answers
        );

        return c.json({ success: true, data: attempt }, 201);
      } catch (error) {
        return handleError(c, error, 'Failed to submit skill exercise');
      }
    }
  );
