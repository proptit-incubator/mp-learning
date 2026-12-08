import { isSkillProven, type SkillJourneyStatus } from '@cio/utils/functions/skill-journey';

import type { RoleJourneySkill } from './types';

export const JOURNEY_STATUS_KEY: Record<SkillJourneyStatus, string> = {
  PROVEN: 'skills.journey.status.proven',
  EXPIRING: 'skills.journey.status.expiring',
  UNVERIFIED: 'skills.journey.status.unverified',
  BELOW: 'skills.journey.status.below',
  NONE: 'skills.journey.status.none'
};

export const JOURNEY_STATUS_PILL: Record<SkillJourneyStatus, string> = {
  PROVEN: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200',
  EXPIRING: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200',
  UNVERIFIED: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200',
  BELOW: 'ui:bg-primary/10 ui:text-primary',
  NONE: 'ui:bg-muted ui:text-muted-foreground'
};

export const JOURNEY_STATUS_TEXT: Record<SkillJourneyStatus, string> = {
  PROVEN: 'text-emerald-700 dark:text-emerald-300',
  EXPIRING: 'text-amber-700 dark:text-amber-300',
  UNVERIFIED: 'text-amber-700 dark:text-amber-300',
  BELOW: 'ui:text-primary',
  NONE: 'ui:text-muted-foreground'
};

export const JOURNEY_STATUS_RING: Record<SkillJourneyStatus, string> = {
  PROVEN: 'border-emerald-500',
  EXPIRING: 'border-amber-500',
  UNVERIFIED: 'border-amber-500 border-dashed',
  BELOW: 'ui:border-primary',
  NONE: 'ui:border-muted-foreground/40 border-dashed'
};

export const JOURNEY_STATUS_FILL: Record<SkillJourneyStatus, string> = {
  PROVEN: 'bg-emerald-500',
  EXPIRING: 'bg-emerald-300 dark:bg-emerald-700',
  UNVERIFIED: 'bg-amber-400',
  BELOW: 'ui:bg-primary',
  NONE: 'ui:bg-muted-foreground/30'
};

/** Status names for a legend, where the "levels still to go" count of BELOW has no single value. */
export const JOURNEY_STATUS_LEGEND_KEY: Record<SkillJourneyStatus, string> = {
  ...JOURNEY_STATUS_KEY,
  BELOW: 'skills.profile.below_target'
};

/** Display order of statuses in a breakdown: from proven down to no evidence. */
export const JOURNEY_STATUS_SEQUENCE: SkillJourneyStatus[] = ['PROVEN', 'EXPIRING', 'UNVERIFIED', 'BELOW', 'NONE'];

export function levelsToTarget(entry: RoleJourneySkill): number {
  return Math.max(0, entry.targetLevel - (entry.level ?? 0));
}

export function provenSkillCount(skills: RoleJourneySkill[]): number {
  return skills.filter((entry) => isSkillProven(entry.status)).length;
}

/** Rank of a status when listing skills by work needed: below target or no evidence first, proven last. */
export const JOURNEY_STATUS_ORDER: Record<SkillJourneyStatus, number> = {
  BELOW: 0,
  NONE: 0,
  UNVERIFIED: 1,
  EXPIRING: 2,
  PROVEN: 3
};

/** Skills that need work first: furthest from target, then unverified, then about to expire, then proven. */
export function sortByWorkNeeded(skills: RoleJourneySkill[]): RoleJourneySkill[] {
  return [...skills].sort(
    (a, b) => JOURNEY_STATUS_ORDER[a.status] - JOURNEY_STATUS_ORDER[b.status] || levelsToTarget(b) - levelsToTarget(a)
  );
}

/**
 * Practice calls that move one skill up to its target, as a ladder: one scenario for each level still to climb,
 * ending at the first that can prove the target, then the rest with those able to prove the target first. Unpassed
 * scenarios come before passed ones on every rung.
 */
export function targetLadder<T extends { id: string; maxLevel: number; passed: boolean }>(
  entry: Pick<RoleJourneySkill, 'level' | 'targetLevel' | 'status'>,
  scenarios: T[]
): T[] {
  const needsTargetProof = entry.status === 'UNVERIFIED' || entry.status === 'EXPIRING';
  const fromLevel = Math.min(needsTargetProof ? entry.targetLevel : (entry.level ?? 0) + 1, entry.targetLevel);
  const ordered = [...scenarios].sort(
    (a, b) =>
      Number(a.maxLevel < fromLevel) - Number(b.maxLevel < fromLevel) ||
      Number(a.passed) - Number(b.passed) ||
      a.maxLevel - b.maxLevel
  );

  const rungs: T[] = [];
  for (const scenario of ordered) {
    if (scenario.maxLevel < fromLevel || rungs.some((rung) => rung.maxLevel === scenario.maxLevel)) continue;
    rungs.push(scenario);
    if (scenario.maxLevel >= entry.targetLevel) break;
  }

  const rest = ordered
    .filter((scenario) => !rungs.includes(scenario))
    .sort((a, b) => Number(a.maxLevel < entry.targetLevel) - Number(b.maxLevel < entry.targetLevel));

  return [...rungs, ...rest];
}
