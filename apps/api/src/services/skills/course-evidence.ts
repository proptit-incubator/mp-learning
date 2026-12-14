import { insertSkillRatings, listCourseSkills } from '@cio/db/queries/skills';
import { capLearningLevel } from '@cio/utils/functions/skill-level';

/** Records one COURSE rating per active skill the course builds, at the course's level capped for learning evidence. */
export async function recordCourseSkillEvidence(params: { organizationId: string; profileId: string; courseId: string }) {
  const { organizationId, profileId, courseId } = params;
  const skills = await listCourseSkills(courseId);

  return insertSkillRatings(
    skills.map((skill) => ({
      organizationId,
      profileId,
      skillId: skill.skillId,
      level: capLearningLevel(skill.level),
      source: 'COURSE',
      courseId
    }))
  );
}
