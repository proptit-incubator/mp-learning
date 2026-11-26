import { authMiddleware } from '@api/middlewares/auth';
import { orgMemberMiddleware } from '@api/middlewares/org-member';
import {
  assignTrainingPath,
  changeTrainingPathDeadline,
  createTrainingPath,
  setTrainingPathLifecycle,
  setTrainingPathReminders,
  decideTrainingPathQa,
  getTrainingPathProgress,
  getTrainingPathCourseDetails,
  getTeamTrainingActionCenter,
  getTrainingPathDeadlineHistory,
  exportTrainingPathProgress,
  listMyTrainingPaths,
  listTeamTrainingPaths,
  listTrainingPathRoles,
  listTrainingPathRoleRules,
  saveTrainingPathRoleRule,
  listTrainingPaths,
  previewTrainingPathRoleTargets,
  searchTrainingPathCourses,
  searchTrainingPathScenarios
} from '@api/services/learning-paths';
import { handleError } from '@api/utils/errors';
import {
  getPathEvaluationSummary,
  listMyPathEvaluations,
  setPathEvaluationEnabled,
  submitPathEvaluation
} from '@api/services/learning-path-evaluations';
import { Hono } from '@api/utils/hono';
import {
  ZLearningPathAssignment,
  ZLearningPathCourseSearch,
  ZLearningPathCourseDetailsParam,
  ZLearningPathCourseDetailsQuery,
  ZLearningPathCreate,
  ZLearningPathDeadlineChange,
  ZLearningPathDeadlineParam,
  ZLearningPathLifecycle,
  ZLearningPathReminderConfig,
  ZLearningPathParam,
  ZLearningPathProgressQuery,
  ZLearningPathRoleTargets,
  ZLearningPathRoleRule,
  ZLearningPathQaParam,
  ZLearningPathQaDecision,
  ZLearningPathEvaluationConfig,
  ZLearningPathEvaluationInput
} from '@cio/utils/validation/learning-path';
import { zValidator } from '@hono/zod-validator';

export const learningPathsRouter = new Hono()
  .use('*', authMiddleware, orgMemberMiddleware)
  .get('/roles', async (context) => {
    try {
      const data = await listTrainingPathRoles(context.req.header('cio-org-id')!, context.get('user')!.id);
      return context.json({ success: true, data }, 200);
    } catch (error) {
      return handleError(context, error, 'Failed to list learning path roles');
    }
  })
  .get('/role-targets', zValidator('query', ZLearningPathRoleTargets), async (context) => {
    try {
      const { roleId, page } = context.req.valid('query');
      const data = await previewTrainingPathRoleTargets(
        context.req.header('cio-org-id')!,
        context.get('user')!.id,
        roleId,
        page
      );
      return context.json({ success: true, data }, 200);
    } catch (error) {
      return handleError(context, error, 'Failed to preview learning path role targets');
    }
  })
  .get('/courses', zValidator('query', ZLearningPathCourseSearch), async (context) => {
    try {
      const data = await searchTrainingPathCourses(
        context.req.header('cio-org-id')!,
        context.get('user')!.id,
        context.req.valid('query').search
      );
      return context.json({ success: true, data }, 200);
    } catch (error) {
      return handleError(context, error, 'Failed to search learning path courses');
    }
  })
  .get('/practice-scenarios', zValidator('query', ZLearningPathCourseSearch), async (context) => {
    try {
      const data = await searchTrainingPathScenarios(
        context.req.header('cio-org-id')!,
        context.get('user')!.id,
        context.req.valid('query').search
      );
      return context.json({ success: true, data }, 200);
    } catch (error) {
      return handleError(context, error, 'Failed to search learning path practice scenarios');
    }
  })
  .get('/team', async (context) => {
    try {
      const data = await listTeamTrainingPaths(context.req.header('cio-org-id')!, context.get('user')!.id);
      return context.json({ success: true, data }, 200);
    } catch (error) {
      return handleError(context, error, 'Failed to list the team learning paths');
    }
  })
  .get('/team-actions', async (context) => {
    try {
      const data = await getTeamTrainingActionCenter(context.req.header('cio-org-id')!, context.get('user')!.id);
      context.header('Cache-Control', 'private, no-store');
      return context.json({ success: true, data }, 200);
    } catch (error) {
      return handleError(context, error, 'Failed to load team training actions');
    }
  })
  .get('/evaluations-mine', async (context) => {
    try {
      const data = await listMyPathEvaluations(context.req.header('cio-org-id')!, context.get('user')!.id);
      return context.json({ success: true, data }, 200);
    } catch (error) {
      return handleError(context, error, 'Failed to list learner evaluations');
    }
  })
  .get('/mine', async (context) => {
    try {
      const data = await listMyTrainingPaths(context.req.header('cio-org-id')!, context.get('user')!.id);
      return context.json({ success: true, data }, 200);
    } catch (error) {
      return handleError(context, error, 'Failed to list assigned learning paths');
    }
  })
  .get('/', async (context) => {
    try {
      const data = await listTrainingPaths(context.req.header('cio-org-id')!, context.get('user')!.id);
      return context.json({ success: true, data }, 200);
    } catch (error) {
      return handleError(context, error, 'Failed to list learning paths');
    }
  })
  .post('/', zValidator('json', ZLearningPathCreate), async (context) => {
    try {
      const data = await createTrainingPath(
        context.req.header('cio-org-id')!,
        context.get('user')!.id,
        context.req.valid('json')
      );
      return context.json({ success: true, data }, 201);
    } catch (error) {
      return handleError(context, error, 'Failed to create learning path');
    }
  })
  .get(
    '/:pathId/progress',
    zValidator('param', ZLearningPathParam),
    zValidator('query', ZLearningPathProgressQuery),
    async (context) => {
      try {
        const data = await getTrainingPathProgress(
          context.req.header('cio-org-id')!,
          context.get('user')!.id,
          context.req.valid('param').pathId,
          context.req.valid('query').page,
          context.req.valid('query').team === '1',
          {
            employeeId: context.req.valid('query').employeeId,
            search: context.req.valid('query').search,
            status: context.req.valid('query').status,
            qa: context.req.valid('query').qa
          }
        );
        return context.json({ success: true, data }, 200);
      } catch (error) {
        return handleError(context, error, 'Failed to load learning path progress');
      }
    }
  )
  .get(
    '/:pathId/progress/:employeeId/courses',
    zValidator('param', ZLearningPathCourseDetailsParam),
    zValidator('query', ZLearningPathCourseDetailsQuery),
    async (context) => {
      context.header('Cache-Control', 'private, no-store');
      try {
        const { pathId, employeeId } = context.req.valid('param');
        const data = await getTrainingPathCourseDetails(
          context.req.header('cio-org-id')!,
          context.get('user')!.id,
          pathId,
          employeeId,
          context.req.valid('query').team === '1'
        );
        return context.json({ success: true, data }, 200);
      } catch (error) {
        return handleError(context, error, 'Failed to load required course details');
      }
    }
  )
  .get(
    '/:pathId/progress-export',
    zValidator('param', ZLearningPathParam),
    zValidator('query', ZLearningPathProgressQuery.omit({ page: true })),
    async (context) => {
      try {
        const query = context.req.valid('query');
        const csv = await exportTrainingPathProgress(
          context.req.header('cio-org-id')!,
          context.get('user')!.id,
          context.req.valid('param').pathId,
          query.team === '1',
          { employeeId: query.employeeId, search: query.search, status: query.status, qa: query.qa }
        );
        return context.body(csv, 200, {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="learning-path-report.csv"',
          'Cache-Control': 'private, no-store'
        });
      } catch (error) {
        return handleError(context, error, 'Failed to export learning path progress');
      }
    }
  )
  .get('/:pathId/deadline/:employeeId', zValidator('param', ZLearningPathDeadlineParam), async (context) => {
    try {
      const { pathId, employeeId } = context.req.valid('param');
      const data = await getTrainingPathDeadlineHistory(
        context.req.header('cio-org-id')!,
        context.get('user')!.id,
        pathId,
        employeeId
      );
      return context.json({ success: true, data }, 200, { 'Cache-Control': 'private, no-store' });
    } catch (error) {
      return handleError(context, error, 'Failed to read deadline history');
    }
  })
  .put(
    '/:pathId/deadline/:employeeId',
    zValidator('param', ZLearningPathDeadlineParam),
    zValidator('json', ZLearningPathDeadlineChange),
    async (context) => {
      try {
        const { pathId, employeeId } = context.req.valid('param');
        const data = await changeTrainingPathDeadline(
          context.req.header('cio-org-id')!,
          context.get('user')!.id,
          pathId,
          employeeId,
          context.req.valid('json')
        );
        return context.json({ success: true, data }, 200);
      } catch (error) {
        return handleError(context, error, 'Failed to change the path deadline');
      }
    }
  )
  .put(
    '/:pathId/lifecycle',
    zValidator('param', ZLearningPathParam),
    zValidator('json', ZLearningPathLifecycle),
    async (context) => {
      try {
        const data = await setTrainingPathLifecycle(
          context.req.header('cio-org-id')!,
          context.get('user')!.id,
          context.req.valid('param').pathId,
          context.req.valid('json').archived
        );
        return context.json({ success: true, data }, 200);
      } catch (error) {
        return handleError(context, error, 'Failed to update the learning path lifecycle');
      }
    }
  )
  .get('/:pathId/evaluation', zValidator('param', ZLearningPathParam), async (context) => {
    try {
      const data = await getPathEvaluationSummary(
        context.req.header('cio-org-id')!,
        context.get('user')!.id,
        context.req.valid('param').pathId
      );
      return context.json({ success: true, data }, 200);
    } catch (error) {
      return handleError(context, error, 'Failed to summarize evaluations');
    }
  })
  .put(
    '/:pathId/reminders',
    zValidator('param', ZLearningPathParam),
    zValidator('json', ZLearningPathReminderConfig),
    async (context) => {
      try {
        const data = await setTrainingPathReminders(
          context.req.header('cio-org-id')!,
          context.get('user')!.id,
          context.req.valid('param').pathId,
          context.req.valid('json').enabled
        );
        return context.json({ success: true, data }, 200);
      } catch (error) {
        return handleError(context, error, 'Failed to configure learning path reminders');
      }
    }
  )
  .put(
    '/:pathId/evaluation',
    zValidator('param', ZLearningPathParam),
    zValidator('json', ZLearningPathEvaluationConfig),
    async (context) => {
      try {
        const data = await setPathEvaluationEnabled(
          context.req.header('cio-org-id')!,
          context.get('user')!.id,
          context.req.valid('param').pathId,
          context.req.valid('json').enabled
        );
        return context.json({ success: true, data }, 200);
      } catch (error) {
        return handleError(context, error, 'Failed to configure evaluations');
      }
    }
  )
  .post(
    '/:pathId/evaluation',
    zValidator('param', ZLearningPathParam),
    zValidator('json', ZLearningPathEvaluationInput),
    async (context) => {
      try {
        const data = await submitPathEvaluation(
          context.req.header('cio-org-id')!,
          context.get('user')!.id,
          context.req.valid('param').pathId,
          context.req.valid('json')
        );
        return context.json({ success: true, data }, 200);
      } catch (error) {
        return handleError(context, error, 'Failed to submit an evaluation');
      }
    }
  )
  .get('/:pathId/role-rules', zValidator('param', ZLearningPathParam), async (context) => {
    try {
      const data = await listTrainingPathRoleRules(
        context.req.header('cio-org-id')!,
        context.get('user')!.id,
        context.req.valid('param').pathId
      );
      return context.json({ success: true, data }, 200);
    } catch (error) {
      return handleError(context, error, 'Failed to list automatic path assignment rules');
    }
  })
  .put(
    '/:pathId/role-rules',
    zValidator('param', ZLearningPathParam),
    zValidator('json', ZLearningPathRoleRule),
    async (context) => {
      try {
        const data = await saveTrainingPathRoleRule(
          context.req.header('cio-org-id')!,
          context.get('user')!.id,
          context.req.valid('param').pathId,
          context.req.valid('json')
        );
        return context.json({ success: true, data }, 200);
      } catch (error) {
        return handleError(context, error, 'Failed to save automatic path assignment rule');
      }
    }
  )
  .post(
    '/:pathId/qa/:employeeId',
    zValidator('param', ZLearningPathQaParam),
    zValidator('json', ZLearningPathQaDecision),
    async (context) => {
      try {
        const { pathId, employeeId } = context.req.valid('param');
        const data = await decideTrainingPathQa(
          context.req.header('cio-org-id')!,
          context.get('user')!.id,
          pathId,
          employeeId,
          context.req.valid('json')
        );
        return context.json({ success: true, data }, 201);
      } catch (error) {
        return handleError(context, error, 'Failed to record learning path QA decision');
      }
    }
  )
  .post(
    '/:pathId/assign',
    zValidator('param', ZLearningPathParam),
    zValidator('json', ZLearningPathAssignment),
    async (context) => {
      try {
        const data = await assignTrainingPath(
          context.req.header('cio-org-id')!,
          context.get('user')!.id,
          context.req.valid('param').pathId,
          context.req.valid('json')
        );
        return context.json({ success: true, data }, 200);
      } catch (error) {
        return handleError(context, error, 'Failed to assign learning path');
      }
    }
  );
