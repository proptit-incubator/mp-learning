import { SKILL_VERIFIED_SOURCES } from '../validation/skills';
import { SKILL_RATING_WINDOW_DAYS, type SkillLevelSummary } from './skill-level';

export type SkillJourneyStatus = 'PROVEN' | 'EXPIRING' | 'UNVERIFIED' | 'BELOW' | 'NONE';

/** A proven skill counts as expiring once its evidence has this many days left or fewer. */
export const SKILL_EXPIRING_SOON_DAYS = 14;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * When the evidence behind the displayed level stops counting: the latest rating of the source in use plus that
 * source's window. Null without a level, and for a source that never expires.
 */
export function skillLevelValidUntil(summary: SkillLevelSummary): string | null {
  if (!summary.source) return null;

  const windowDays = SKILL_RATING_WINDOW_DAYS[summary.source];
  const latest = summary.bySource[summary.source];
  if (windowDays === null || !latest) return null;

  return new Date(Date.parse(latest.lastAt) + windowDays * DAY_MS).toISOString();
}

/** Whole days until `validUntil`, rounded up; zero once it has passed. */
export function daysUntil(validUntil: string, now: Date = new Date()): number {
  return Math.max(0, Math.ceil((Date.parse(validUntil) - now.getTime()) / DAY_MS));
}

/**
 * Where one skill of a job role stands for a person. PROVEN and EXPIRING both mean the target is met from a verified
 * source; UNVERIFIED means it is met only by a manager or self rating; BELOW has a level under target; NONE has no
 * level at all.
 */
export function skillJourneyStatus(
  summary: SkillLevelSummary,
  targetLevel: number,
  now: Date = new Date()
): SkillJourneyStatus {
  if (summary.level === null || summary.source === null) return 'NONE';
  if (summary.level < targetLevel) return 'BELOW';
  if (!SKILL_VERIFIED_SOURCES.includes(summary.source)) return 'UNVERIFIED';

  const validUntil = skillLevelValidUntil(summary);
  if (validUntil && daysUntil(validUntil, now) <= SKILL_EXPIRING_SOON_DAYS) return 'EXPIRING';

  return 'PROVEN';
}

export function isSkillProven(status: SkillJourneyStatus): boolean {
  return status === 'PROVEN' || status === 'EXPIRING';
}
