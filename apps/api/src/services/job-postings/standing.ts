import { requiredForRole, roleReadiness } from '@cio/utils/functions/skill-readiness';

import { summarizeRatingRows, type SkillRatingRow } from '@api/services/skills/profile';

export interface PostingRoleSkill {
  skillId: string;
  targetLevel: number;
  isCore: boolean;
}

/**
 * One person's standing against a posting's job role from their ratings: each role skill with the current level and
 * whether it meets the target, the readiness verdict, and how many of the skills the role is judged on are met.
 */
export function roleStanding(roleSkills: PostingRoleSkill[], ratings: SkillRatingRow[]) {
  const skills = roleSkills.map((roleSkill) => {
    const summary = summarizeRatingRows(ratings.filter((rating) => rating.skillId === roleSkill.skillId));

    return {
      ...roleSkill,
      level: summary.level,
      source: summary.source,
      met: (summary.level ?? 0) >= roleSkill.targetLevel
    };
  });
  const required = requiredForRole(skills);

  return {
    readiness: roleReadiness(skills),
    requiredCount: required.length,
    metCount: required.filter((skill) => skill.met).length,
    skills
  };
}
