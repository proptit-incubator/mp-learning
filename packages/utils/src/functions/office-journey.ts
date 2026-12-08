export const OFFICE_DAILY_MISSION_COUNT = 3;
export const OFFICE_MISSION_KINDS = [
  'ASSIGNED_PRACTICE',
  'CONTINUE_COURSE',
  'SKILL_PRACTICE',
  'RETRY_CALL',
  'REFRESH_SKILL',
  'FREE_PRACTICE'
] as const;
export const OFFICE_MISSION_STATUSES = ['OPEN', 'DONE'] as const;
export const OFFICE_STREAK_HISTORY_DAYS = 400;

export type OfficeMissionKind = (typeof OFFICE_MISSION_KINDS)[number];
export type OfficeMissionStatus = (typeof OFFICE_MISSION_STATUSES)[number];
export type OfficeMissionTargetType = 'lesson' | 'practice_scenario' | 'practice_any';

/** One piece of real learning a person could do today, before it is ranked into the day's plan. */
export interface OfficeMissionCandidate {
  kind: OfficeMissionKind;
  targetType: OfficeMissionTargetType;
  /** The lesson or scenario to do; null when any practice call counts. */
  targetId: string | null;
  /** The course of a lesson target, needed to build its link. */
  courseId: string | null;
  title: string;
  /** The skill the mission trains, when it was chosen to close a skill gap. */
  skillName: string | null;
  estimatedMinutes: number;
}

const MISSION_PRIORITY: Record<OfficeMissionKind, number> = {
  ASSIGNED_PRACTICE: 0,
  SKILL_PRACTICE: 1,
  RETRY_CALL: 2,
  REFRESH_SKILL: 3,
  CONTINUE_COURSE: 4,
  FREE_PRACTICE: 5
};

/**
 * Picks the day's missions from the candidates: assigned practice first, then practice for a skill gap, a retry of
 * a call that did not pass, practice for a proven skill whose evidence is about to lapse, the next lesson of a
 * course, and a free practice call last. No target appears twice, and where possible the plan mixes
 * practice with a lesson instead of filling up with one kind.
 */
export function planOfficeMissions(
  candidates: OfficeMissionCandidate[],
  count: number = OFFICE_DAILY_MISSION_COUNT
): OfficeMissionCandidate[] {
  const seen = new Set<string>();
  const unique = candidates.filter((candidate) => {
    const key = `${candidate.targetType}:${candidate.targetId ?? ''}`;
    if (seen.has(key)) return false;

    seen.add(key);

    return true;
  });
  const ranked = [...unique].sort((a, b) => MISSION_PRIORITY[a.kind] - MISSION_PRIORITY[b.kind]);
  const firstLesson = ranked.find((candidate) => candidate.targetType === 'lesson');
  const firstPractice = ranked.find((candidate) => candidate.targetType !== 'lesson');
  const mandatory = ranked.filter((candidate) => candidate.kind === 'ASSIGNED_PRACTICE').slice(0, count);
  const plan = [...mandatory];
  for (const candidate of [firstPractice, firstLesson, ...ranked]) {
    if (plan.length >= count) break;
    if (candidate && !plan.includes(candidate)) plan.push(candidate);
  }

  return plan.sort((a, b) => MISSION_PRIORITY[a.kind] - MISSION_PRIORITY[b.kind]);
}

/** Whether a settled learning event completes a mission. */
export function officeMissionMatches(
  mission: { targetType: string; targetId: string | null },
  done: { type: 'lesson'; lessonId: string } | { type: 'practice'; scenarioId: string }
): boolean {
  if (done.type === 'lesson') return mission.targetType === 'lesson' && mission.targetId === done.lessonId;
  if (mission.targetType === 'practice_any') return true;

  return mission.targetType === 'practice_scenario' && mission.targetId === done.scenarioId;
}

export const OFFICE_BUDDY_CUES = [
  'PLAN_DONE',
  'ASSIGNED_WAITING',
  'STREAK_AT_RISK',
  'KEEP_GOING',
  'START',
  'FREE_DAY'
] as const;
export type OfficeBuddyCue = (typeof OFFICE_BUDDY_CUES)[number];

/** What MP Buddy should say first, given the day's plan and the streak. */
export function officeBuddyCue(
  missions: { kind: string; status: string }[],
  streak: Pick<OfficeStreak, 'current' | 'hasLearnedToday'>
): OfficeBuddyCue {
  if (!missions.length) return 'FREE_DAY';

  const open = missions.filter((mission) => mission.status !== 'DONE');
  if (!open.length) return 'PLAN_DONE';
  if (open.some((mission) => mission.kind === 'ASSIGNED_PRACTICE')) return 'ASSIGNED_WAITING';
  if (streak.current > 0 && !streak.hasLearnedToday) return 'STREAK_AT_RISK';

  return open.length < missions.length ? 'KEEP_GOING' : 'START';
}

export interface OfficeStreak {
  /** Learning days in a row up to today or the last working day, not counting protected rest days. */
  current: number;
  longest: number;
  /** Learning days in the calendar week of `today`, Monday first. */
  daysThisWeek: number;
  totalDays: number;
  hasLearnedToday: boolean;
  /** 0 to 4: how far the streak plant on the desk has grown. It grows with total days and never shrinks. */
  plantStage: number;
}

const PLANT_STAGE_DAYS = [1, 5, 15, 40];
const DAY_MS = 86_400_000;

function toDayNumber(day: string): number {
  return Math.floor(Date.parse(`${day}T00:00:00Z`) / DAY_MS);
}

function weekdayOf(dayNumber: number): number {
  return (((dayNumber + 4) % 7) + 7) % 7;
}

/**
 * The learning streak from the business days on which a person learned. A streak counts days of real learning
 * only. The rest days given (0 is Sunday, 6 is Saturday) and the `protectedDays` a streak freeze covered never break
 * a streak, and learning on one still counts. A streak not yet continued today is kept until a working day is missed.
 */
export function officeStreak(
  learningDays: Iterable<string>,
  today: string,
  restWeekdays: readonly number[] = [0, 6],
  protectedDays: Iterable<string> = []
): OfficeStreak {
  const days = new Set([...learningDays].map(toDayNumber));
  const todayNumber = toDayNumber(today);
  const covered = new Set([...protectedDays].map(toDayNumber));
  const isRest = (dayNumber: number) => restWeekdays.includes(weekdayOf(dayNumber)) || covered.has(dayNumber);
  const sorted = [...days].sort((a, b) => a - b);
  let longest = 0;
  let run = 0;
  let previous: number | null = null;
  for (const day of sorted) {
    let isContinuing = previous !== null;
    for (let gap = (previous ?? day) + 1; gap < day; gap += 1) {
      if (!isRest(gap)) isContinuing = false;
    }

    run = isContinuing ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = day;
  }

  let current = 0;
  let cursor = todayNumber;
  let isAlive = true;
  while (isAlive && cursor >= (sorted[0] ?? todayNumber + 1)) {
    if (days.has(cursor)) current += 1;
    else if (cursor !== todayNumber && !isRest(cursor)) isAlive = false;

    cursor -= 1;
  }

  const monday = todayNumber - ((weekdayOf(todayNumber) + 6) % 7);
  const daysThisWeek = sorted.filter((day) => day >= monday && day <= todayNumber).length;

  return {
    current,
    longest: Math.max(longest, current),
    daysThisWeek,
    totalDays: sorted.length,
    hasLearnedToday: days.has(todayNumber),
    plantStage: PLANT_STAGE_DAYS.filter((threshold) => sorted.length >= threshold).length
  };
}

/** Free streak freezes every calendar month, used by themselves on a missed working day. */
export const OFFICE_STREAK_MONTHLY_FREEZES = 2;
/** What one extra freeze costs, and how many extra freezes a person can hold at once. */
export const OFFICE_STREAK_FREEZE_PRICE = 100;
export const OFFICE_STREAK_FREEZE_MAX_OWNED = 2;

export type OfficeStreakFreezeSource = 'MONTHLY' | 'PURCHASED';

function toDay(dayNumber: number): string {
  return new Date(dayNumber * DAY_MS).toISOString().slice(0, 10);
}

/**
 * The working days missed since the person last learned before today, oldest first, leaving out rest days and days
 * a freeze already covers. These are the days that would break the streak; empty when nothing is at stake.
 */
export function officeStreakGap(
  learningDays: Iterable<string>,
  protectedDays: Iterable<string>,
  today: string,
  restWeekdays: readonly number[] = [0, 6]
): string[] {
  const todayNumber = toDayNumber(today);
  const before = [...learningDays].map(toDayNumber).filter((day) => day < todayNumber);
  if (!before.length) return [];

  const covered = new Set([...protectedDays].map(toDayNumber));
  const gap: string[] = [];
  for (let day = Math.max(...before) + 1; day < todayNumber; day += 1) {
    if (!restWeekdays.includes(weekdayOf(day)) && !covered.has(day)) gap.push(toDay(day));
  }

  return gap;
}

/**
 * Which freeze covers each day of `gap`: this month's free ones first, then the ones the person bought. Returns null
 * when there are not enough to cover the whole gap, since a freeze that cannot save the streak would be wasted.
 */
export function planOfficeStreakFreezes(
  gap: readonly string[],
  monthlyUsed: Readonly<Record<string, number>>,
  owned: number,
  monthlyAllowance: number = OFFICE_STREAK_MONTHLY_FREEZES
): { day: string; source: OfficeStreakFreezeSource }[] | null {
  const used = { ...monthlyUsed };
  let left = owned;
  const plan: { day: string; source: OfficeStreakFreezeSource }[] = [];
  for (const day of [...gap].sort()) {
    const month = day.slice(0, 7);
    if ((used[month] ?? 0) < monthlyAllowance) {
      used[month] = (used[month] ?? 0) + 1;
      plan.push({ day, source: 'MONTHLY' });
    } else if (left > 0) {
      left -= 1;
      plan.push({ day, source: 'PURCHASED' });
    } else {
      return null;
    }
  }

  return plan;
}
