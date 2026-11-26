import { Hono } from '@api/utils/hono';
import { ZAttendancePresentSelection, ZAttendanceUpsert } from '@cio/utils/validation/attendance';
import { z } from 'zod';
import { authMiddleware } from '@api/middlewares/auth';
import { courseTeamMemberMiddleware } from '@api/middlewares/course-team-member';
import { handleError } from '@api/utils/errors';
import { recordPresentSelection, upsertAttendanceService } from '@api/services/attendance';
import { orgMemberMiddleware } from '@api/middlewares/org-member';
import { zValidator } from '@hono/zod-validator';

export const attendanceRouter = new Hono().post(
  '/',
  authMiddleware,
  courseTeamMemberMiddleware,
  zValidator('json', ZAttendanceUpsert),
  async (c) => {
    try {
      const courseId = c.req.param('courseId')!;
      const data = c.req.valid('json');
      const attendance = await upsertAttendanceService(courseId, data);

      return c.json({ success: true, data: attendance }, 201);
    } catch (error) {
      return handleError(c, error, 'Failed to upsert attendance');
    }
  }
).post(
  '/present-selection',
  authMiddleware,
  orgMemberMiddleware,
  zValidator('param', z.object({ courseId: z.uuid().toLowerCase() })),
  courseTeamMemberMiddleware,
  zValidator('json', ZAttendancePresentSelection),
  async (c) => {
    try {
      const { courseId } = c.req.valid('param');
      const data = c.req.valid('json');
      const attendance = await recordPresentSelection(c.get('orgId')!, courseId, c.get('user')!.id, data);
      return c.json({ success: true, data: attendance }, 201);
    } catch (error) {
      return handleError(c, error, 'Failed to record selected attendance');
    }
  }
);
