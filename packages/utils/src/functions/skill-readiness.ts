import { SKILL_VERIFIED_SOURCES, type TSkillRatingSource } from '../validation/skills';

export type SkillReadiness = 'READY' | 'UNVERIFIED' | 'NOT_READY';

export interface SkillRequirement {
  targetLevel: number;
  isCore: boolean;
  level: number | null;
  source: TSkillRatingSource | null;
  verified?: boolean;
}

/** The skills a job role is judged on: its core skills, or every skill when none is core. */
export function requiredForRole<TSkill extends { isCore: boolean }>(skills: TSkill[]): TSkill[] {
  const core = skills.filter((skill) => skill.isCore);

  return core.length ? core : skills;
}

/**
 * Whether a person is ready for a job role, judged on `requiredForRole`. READY needs each of those skills at target
 * from a verified source; UNVERIFIED means all are at target but at least one rests on a manager or self rating.
 * Returns null for a role without skills.
 */
export function roleReadiness(requirements: SkillRequirement[]): SkillReadiness | null {
  const required = requiredForRole(requirements);
  if (!required.length) return null;

  if (required.some((requirement) => requirement.verified === false && requirement.level === null)) {
    const belowTarget = required.some(
      (requirement) => requirement.level !== null && requirement.level < requirement.targetLevel
    );
    return belowTarget ? 'NOT_READY' : 'UNVERIFIED';
  }

  const atTarget = required.every((requirement) => (requirement.level ?? 0) >= requirement.targetLevel);
  if (!atTarget) return 'NOT_READY';

  const verified = required.every(
    (requirement) =>
      requirement.verified ?? (requirement.source !== null && SKILL_VERIFIED_SOURCES.includes(requirement.source))
  );

  return verified ? 'READY' : 'UNVERIFIED';
}
