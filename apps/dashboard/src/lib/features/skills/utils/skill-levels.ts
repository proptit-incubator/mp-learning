import type { TSkillRatingSource } from '@cio/utils/validation/skills';

export const SKILL_LEVEL_VALUES = [1, 2, 3, 4] as const;

/** Translation key of a level's name: 1 Đang học, 2 Cơ bản, 3 Thành thạo, 4 Xuất sắc. */
export function skillLevelKey(level: number): string {
  return `skills.levels.${level}`;
}

export function skillSourceKey(source: TSkillRatingSource): string {
  return `skills.sources.${source}`;
}

export type SkillGapTone = 'met' | 'close' | 'far' | 'none';

/** How far a level sits from its target: met, one level short, two or more short, or no data. */
export function skillGapTone(level: number | null, targetLevel: number | null): SkillGapTone {
  if (level === null) return 'none';
  if (targetLevel === null || level >= targetLevel) return 'met';

  return targetLevel - level === 1 ? 'close' : 'far';
}

export const SKILL_TONE_CLASS: Record<SkillGapTone, string> = {
  met: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200',
  close: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200',
  far: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-200',
  none: 'ui:bg-muted ui:text-muted-foreground'
};
