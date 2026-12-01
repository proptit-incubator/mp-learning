export const LEARNING_LEADERBOARD_PERIODS = ['week', 'month', 'all'] as const;
export type LearningLeaderboardPeriod = (typeof LEARNING_LEADERBOARD_PERIODS)[number];

export const LEARNING_ACTIVITY_WINDOW_DAYS = 365;
export const LEARNING_STREAK_HISTORY_DAYS = 120;

export interface LearnerXpFacts {
  profileId: string;
  fullname: string;
  /** MP Office EXP earned in the period. */
  xp: number;
  /** When the learner last earned EXP in the period. */
  lastEarnedAt: string | null;
}

export type RankedLearner<T extends LearnerXpFacts> = T & { rank: number };

const DAY_MS = 86_400_000;

function dayNumber(day: string): number {
  return Math.floor(Date.parse(`${day}T00:00:00Z`) / DAY_MS);
}

/** The business day `offset` days after `day` (negative goes back). */
export function shiftLearningDay(day: string, offset: number): string {
  return new Date((dayNumber(day) + offset) * DAY_MS).toISOString().slice(0, 10);
}

/** Calendar days from `from` to `to`, counting both ends, never below 1. */
export function learningDaysInclusive(from: string, to: string): number {
  return Math.max(1, dayNumber(to) - dayNumber(from) + 1);
}

/** The first business day of the period that contains `today`; null for all time. Weeks start on Monday. */
export function learningPeriodStartDay(period: LearningLeaderboardPeriod, today: string): string | null {
  if (period === 'all') return null;
  if (period === 'month') return `${today.slice(0, 7)}-01`;

  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
  const daysSinceMonday = (weekday + 6) % 7;

  return shiftLearningDay(today, -daysSinceMonday);
}

function compareLastEarned(first: string | null, second: string | null): number {
  if (first === second) return 0;
  if (first === null) return 1;
  if (second === null) return -1;

  return Date.parse(first) - Date.parse(second);
}

/**
 * Ranks learners with EXP: most EXP first, then whoever reached their total first, then by name. Learners without EXP
 * are left out. Ranks are unique and start at 1.
 */
export function rankLearners<T extends LearnerXpFacts>(learners: T[]): RankedLearner<T>[] {
  return learners
    .filter((learner) => learner.xp > 0)
    .sort(
      (first, second) =>
        second.xp - first.xp ||
        compareLastEarned(first.lastEarnedAt, second.lastEarnedAt) ||
        first.fullname.localeCompare(second.fullname, 'vi')
    )
    .map((learner, index) => ({ ...learner, rank: index + 1 }));
}

export interface LearningDepartmentFacts {
  departmentId: string;
  name: string;
  memberCount: number;
  isViewerDepartment: boolean;
}

export interface DepartmentLearnerXp {
  departmentId: string | null;
  fullname: string;
  xp: number;
}

export interface RankedDepartment extends LearningDepartmentFacts {
  rank: number;
  xp: number;
  rankedMembers: number;
  topMember: { fullname: string; xp: number } | null;
}

/**
 * Ranks every department by the EXP of its learners: most EXP first, then more members with EXP, then by name.
 * `learners` must already be ranked, best first, so each department's top member is its first learner.
 */
export function rankDepartments(
  departments: LearningDepartmentFacts[],
  learners: DepartmentLearnerXp[]
): RankedDepartment[] {
  const learnersByDepartment = new Map<string, DepartmentLearnerXp[]>();
  for (const learner of learners) {
    if (learner.departmentId === null || learner.xp <= 0) continue;

    const members = learnersByDepartment.get(learner.departmentId) ?? [];
    members.push(learner);
    learnersByDepartment.set(learner.departmentId, members);
  }

  return departments
    .map((department) => {
      const members = learnersByDepartment.get(department.departmentId) ?? [];
      const xp = members.reduce((sum, member) => sum + member.xp, 0);
      const topMember = members[0] ? { fullname: members[0].fullname, xp: members[0].xp } : null;

      return { ...department, xp, rankedMembers: members.length, topMember };
    })
    .sort(
      (first, second) =>
        second.xp - first.xp ||
        second.rankedMembers - first.rankedMembers ||
        first.name.localeCompare(second.name, 'vi')
    )
    .map((department, index) => ({ ...department, rank: index + 1 }));
}
