import {
  ZLessonGetParam,
  ZLessonVideoQuestionAnswer,
  ZLessonVideoQuestionAnswerParam,
  ZLessonVideoQuestionsParam,
  ZLessonVideoQuestionsReplace
} from '@cio/utils/validation/lesson';
import {
  answerLessonVideoQuestionService,
  listLearnerLessonVideoQuestions,
  replaceLessonVideoQuestionsService
} from '@api/services/lesson';
import { assertEnrolledStudentContentAccess } from '@api/services/course/access';
import { listLessonVideoQuestions } from '@cio/db/queries/lesson';
import { ContentType } from '@cio/utils/constants';

import { Hono } from '@api/utils/hono';
import { authMiddleware } from '@api/middlewares/auth';
import { courseMemberMiddleware } from '@api/middlewares/course-member';
import { courseTeamMemberMiddleware } from '@api/middlewares/course-team-member';
import { courseContentScopeMiddleware } from '@api/middlewares/course-content-scope';
import { handleError } from '@api/utils/errors';
import { zValidator } from '@hono/zod-validator';

export const lessonVideoQuestionRouter = new Hono()
  .get(
    '/',
    authMiddleware,
    courseMemberMiddleware,
    courseContentScopeMiddleware,
    zValidator('param', ZLessonGetParam),
    async (c) => {
      try {
        const user = c.get('user')!;
        const courseId = c.req.param('courseId')!;
        const { lessonId } = c.req.valid('param');

        await assertEnrolledStudentContentAccess({
          courseId,
          profileId: user.id,
          contentId: lessonId,
          type: ContentType.Lesson
        });

        const questions = await listLearnerLessonVideoQuestions(lessonId, user.id);

        return c.json({ success: true, data: questions }, 200);
      } catch (error) {
        return handleError(c, error, 'Failed to list video questions');
      }
    }
  )
  .get(
    '/manage',
    authMiddleware,
    courseTeamMemberMiddleware,
    courseContentScopeMiddleware,
    zValidator('param', ZLessonGetParam),
    async (c) => {
      try {
        const { lessonId } = c.req.valid('param');
        const questions = await listLessonVideoQuestions(lessonId);

        return c.json({ success: true, data: questions }, 200);
      } catch (error) {
        return handleError(c, error, 'Failed to list video questions');
      }
    }
  )
  .put(
    '/:assetId',
    authMiddleware,
    courseTeamMemberMiddleware,
    courseContentScopeMiddleware,
    zValidator('param', ZLessonVideoQuestionsParam),
    zValidator('json', ZLessonVideoQuestionsReplace),
    async (c) => {
      try {
        const { lessonId, assetId } = c.req.valid('param');
        const { questions } = c.req.valid('json');
        const saved = await replaceLessonVideoQuestionsService(lessonId, assetId, questions);

        return c.json({ success: true, data: saved }, 200);
      } catch (error) {
        return handleError(c, error, 'Failed to save video questions');
      }
    }
  )
  .post(
    '/:questionId/answer',
    authMiddleware,
    courseMemberMiddleware,
    courseContentScopeMiddleware,
    zValidator('param', ZLessonVideoQuestionAnswerParam),
    zValidator('json', ZLessonVideoQuestionAnswer),
    async (c) => {
      try {
        const user = c.get('user')!;
        const { courseId, lessonId, questionId } = c.req.valid('param');
        const { optionIds } = c.req.valid('json');

        await assertEnrolledStudentContentAccess({
          courseId,
          profileId: user.id,
          contentId: lessonId,
          type: ContentType.Lesson
        });

        const result = await answerLessonVideoQuestionService(lessonId, questionId, user.id, optionIds);

        return c.json({ success: true, data: result }, 200);
      } catch (error) {
        return handleError(c, error, 'Failed to answer video question');
      }
    }
  );
