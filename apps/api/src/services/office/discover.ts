import { getEnrolledCourses } from '@cio/db/queries/course/course';
import { listCoursesForSkills } from '@cio/db/queries/skills';
import { resolveCourseBannerImage } from '@cio/utils/functions';

import { listCourseLibrary } from '@api/services/course/library';
import { getPracticeHome } from '@api/services/practice/home';

import { assertOfficeEnabled } from './settings';

const CONTINUE_LIMIT = 4;
const SKILL_LIMIT = 4;
const PICKS_PER_SKILL = 2;
const LIBRARY_LIMIT = 6;

function percent(done: number, total: number): number {
  return total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
}

/**
 * What the office bookshelf offers one person: the courses they are in the middle of, the skills of their job role
 * with what to do next for each skill still below target, and courses from the library they have not started.
 * Everything comes from their own enrolments, skill ratings and job role.
 */
export async function getOfficeDiscover(organizationId: string, profileId: string) {
  await assertOfficeEnabled(organizationId);

  const [enrolled, practice, library] = await Promise.all([
    getEnrolledCourses({ orgId: organizationId, profileId }),
    getPracticeHome(organizationId, profileId),
    listCourseLibrary(organizationId, profileId, { limit: LIBRARY_LIMIT }, true).catch(() => ({ data: [] }))
  ]);

  const continueCourses = enrolled
    .map((course) => {
      const total = course.lessonCount + course.exerciseCount;
      const done = course.progressRate + course.exercisesCompleted;

      return {
        id: course.id,
        title: course.title,
        bannerImage: resolveCourseBannerImage(course),
        progress: percent(done, total),
        isAssigned: course.enrollment?.kind === 'ASSIGNED',
        dueDate: course.enrollment?.dueDate ?? null,
        isStarted: done > 0
      };
    })
    .filter((course) => course.progress < 100)
    .sort(
      (a, b) =>
        Number(b.isAssigned) - Number(a.isAssigned) ||
        (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') ||
        Number(b.isStarted) - Number(a.isStarted) ||
        b.progress - a.progress
    )
    .slice(0, CONTINUE_LIMIT);

  const skills = [...practice.skills]
    .map((skill) => ({ ...skill, gap: Math.max(0, skill.targetLevel - (skill.level ?? 0)) }))
    .sort((a, b) => b.gap - a.gap || a.name.localeCompare(b.name, 'vi'))
    .slice(0, SKILL_LIMIT);
  const gapSkillIds = skills.filter((skill) => skill.gap > 0).map((skill) => skill.skillId);
  const skillCourses = await listCoursesForSkills(organizationId, gapSkillIds);
  const scenarioTitle = new Map(practice.scenarios.map((scenario) => [scenario.id, scenario.title]));

  return {
    jobRole: practice.jobRole,
    continueCourses,
    skills: skills.map((skill) => ({
      skillId: skill.skillId,
      name: skill.name,
      level: skill.level,
      targetLevel: skill.targetLevel,
      gap: skill.gap,
      scenarios: practice.recommendations
        .filter((pick) => pick.skillId === skill.skillId)
        .slice(0, PICKS_PER_SKILL)
        .map((pick) => ({ id: pick.scenarioId, title: scenarioTitle.get(pick.scenarioId) ?? '' })),
      courses: skillCourses
        .filter((course) => course.skillId === skill.skillId)
        .slice(0, PICKS_PER_SKILL)
        .map((course) => ({ id: course.id, title: course.title }))
    })),
    library: library.data.map((course) => ({
      id: course.id,
      title: course.title,
      description: course.description,
      bannerImage: course.bannerImage,
      lessonCount: course.lessonCount
    }))
  };
}
