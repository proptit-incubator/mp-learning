import { listCourseSkills, replaceCourseSkills } from '@cio/db/queries/skills';
import { getCourseOrganizationId } from '@cio/db/queries/tag';
import type { TCourseSkillsUpdate } from '@cio/utils/validation/skills';

import { AppError, ErrorCodes } from '@api/utils/errors';
import { requireActiveSkills } from './library';

async function assertCourseInOrganization(orgId: string, courseId: string) {
  if ((await getCourseOrganizationId(courseId)) !== orgId) {
    throw new AppError('Course not found', ErrorCodes.COURSE_NOT_FOUND, 404);
  }
}

export async function getCourseSkills(orgId: string, courseId: string) {
  await assertCourseInOrganization(orgId, courseId);

  return listCourseSkills(courseId);
}

export async function setCourseSkills(orgId: string, courseId: string, data: TCourseSkillsUpdate) {
  await assertCourseInOrganization(orgId, courseId);

  const unique = new Map(data.skills.map((skill) => [skill.skillId, skill.level]));
  await requireActiveSkills(orgId, [...unique.keys()], 'skills');
  await replaceCourseSkills(
    courseId,
    [...unique].map(([skillId, level]) => ({ skillId, level }))
  );

  return listCourseSkills(courseId);
}
