import { readCourseUnpublishImpact } from '@cio/db/queries/course/unpublish-impact';
import { getEmployeeAccess } from '@cio/db/queries/organization';
import { AppError, ErrorCodes } from '@api/utils/errors';

export async function getCourseUnpublishImpact(organizationId: string, courseId: string, profileId: string) {
  const access = await getEmployeeAccess(organizationId, profileId);
  if (!access?.canManageCourses) throw new AppError('Unauthorized', ErrorCodes.FORBIDDEN, 403);

  const impact = await readCourseUnpublishImpact(organizationId, courseId);
  if (!impact) throw new AppError('Course not found', ErrorCodes.COURSE_NOT_FOUND, 404);

  return impact;
}
