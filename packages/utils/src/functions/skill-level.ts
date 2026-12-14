import { SKILL_LEARNING_LEVEL_CAP, SKILL_RATING_SOURCES, type TSkillRatingSource } from '../validation/skills';

export interface SkillRatingInput {
  source: TSkillRatingSource;
  level: number;
  createdAt: string;
}

export interface SkillSourceSummary {
  level: number;
  count: number;
  lastAt: string;
}

export interface SkillLevelSummary {
  level: number | null;
  source: TSkillRatingSource | null;
  bySource: Partial<Record<TSkillRatingSource, SkillSourceSummary>>;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** How long a rating from each source counts toward the current level, in days. Self ratings never expire. */
export const SKILL_RATING_WINDOW_DAYS: Record<TSkillRatingSource, number | null> = {
  REVIEW: 180,
  PRACTICE: 120,
  MANAGER: 180,
  EXERCISE: 365,
  COURSE: 365,
  SELF: null
};

/** The current level counts only the most recent AI-graded practice calls. */
export const SKILL_PRACTICE_SAMPLE = 5;

/** The highest level an AI grade can award on a scenario of each difficulty. */
export const SKILL_PRACTICE_DIFFICULTY_CAP = { EASY: 2, MEDIUM: 3, HARD: 4 } as const;

function lowerMedian(levels: number[]): number {
  const sorted = [...levels].sort((a, b) => a - b);

  return sorted[Math.floor((sorted.length - 1) / 2)];
}

/**
 * Summarizes one person's ratings of one skill. Each source yields one level: the median of the latest practice
 * grades, otherwise the latest rating inside the source's window. The displayed level comes from the strongest
 * source that has one, in the order of `SKILL_RATING_SOURCES`.
 */
export function summarizeSkillRatings(ratings: SkillRatingInput[], now: Date = new Date()): SkillLevelSummary {
  const bySource: SkillLevelSummary['bySource'] = {};

  for (const source of SKILL_RATING_SOURCES) {
    const windowDays = SKILL_RATING_WINDOW_DAYS[source];
    const cutoff = windowDays === null ? -Infinity : now.getTime() - windowDays * DAY_MS;
    const recent = ratings
      .filter((rating) => rating.source === source && Date.parse(rating.createdAt) >= cutoff)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    if (!recent.length) continue;

    const level =
      source === 'PRACTICE'
        ? lowerMedian(recent.slice(0, SKILL_PRACTICE_SAMPLE).map((rating) => rating.level))
        : recent[0].level;

    bySource[source] = { level, count: recent.length, lastAt: recent[0].createdAt };
  }

  const source = SKILL_RATING_SOURCES.find((candidate) => bySource[candidate]) ?? null;

  return { level: source ? bySource[source]!.level : null, source, bySource };
}

/** Caps an AI practice grade by the scenario's difficulty. */
export function capPracticeLevel(level: number, difficulty: keyof typeof SKILL_PRACTICE_DIFFICULTY_CAP): number {
  return Math.min(level, SKILL_PRACTICE_DIFFICULTY_CAP[difficulty]);
}

/** Caps the level a course or skill exercise awards at `SKILL_LEARNING_LEVEL_CAP`. */
export function capLearningLevel(level: number): number {
  return Math.min(level, SKILL_LEARNING_LEVEL_CAP);
}
