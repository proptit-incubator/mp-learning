export const OFFICE_DAILY_MISSION_COUNT = 3;
export const OFFICE_MISSION_KINDS = [
  'ASSIGNED_PRACTICE',
  'CONTINUE_COURSE',
  'SKILL_PRACTICE',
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
  CONTINUE_COURSE: 2,
  FREE_PRACTICE: 3
};

/**
 * Picks the day's missions from the candidates: assigned practice first, then practice for a skill gap, then the
 * next lesson of a course, and a free practice call last. No target appears twice, and where possible the plan mixes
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
 * The learning streak from the business days on which a person earned EXP. A streak counts days of real learning
 * only. The rest days given (0 is Sunday, 6 is Saturday) are protected: missing one never breaks a streak, and
 * learning on one still counts. A streak that has not been continued today is kept until a working day is missed.
 */
export function officeStreak(
  learningDays: Iterable<string>,
  today: string,
  restWeekdays: readonly number[] = [0, 6]
): OfficeStreak {
  const days = new Set([...learningDays].map(toDayNumber));
  const todayNumber = toDayNumber(today);
  const isRest = (dayNumber: number) => restWeekdays.includes(weekdayOf(dayNumber));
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
