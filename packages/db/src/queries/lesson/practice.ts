import * as schema from '@db/schema';

import { and, db, eq, ne } from '@db/drizzle';
import { ROLE } from '@cio/utils/constants';

/** Practice-pass lessons on `scenarioId` in live courses where `profileId` is enrolled as a learner. */
export async function listLearnerPracticeLessonsByScenario(scenarioId: string, profileId: string) {
  try {
    return await db
      .selectDistinct({ id: schema.lesson.id, courseId: schema.lesson.courseId })
      .from(schema.lesson)
      .innerJoin(schema.course, eq(schema.course.id, schema.lesson.courseId))
      .innerJoin(schema.groupmember, eq(schema.groupmember.groupId, schema.course.groupId))
      .where(
        and(
          eq(schema.lesson.practiceScenarioId, scenarioId),
          eq(schema.lesson.completionPolicy, 'practice_pass'),
          eq(schema.groupmember.profileId, profileId),
          eq(schema.groupmember.roleId, ROLE.STUDENT),
          ne(schema.course.status, 'DELETED')
        )
      );
  } catch (error) {
    console.error('listLearnerPracticeLessonsByScenario error:', error);
    throw new Error('Failed to list practice lessons for scenario');
  }
}
