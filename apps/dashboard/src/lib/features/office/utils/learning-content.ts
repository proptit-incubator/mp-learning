import { officeBusinessDay } from '@cio/utils/functions/office-rewards';

import { buildHeatmapGrid } from '$features/learning-stats/utils/heatmap-utils';
import type { LearningActivity } from '$features/learning-stats/utils/types';

import type { OfficeHonorBoardContent } from '../scene/honor-corner';
import type { OfficeActivityContent, OfficeDeskScreenContent, OfficeHonorContent } from '../scene/office-scene';
import type { OfficeToday } from './types';
import type { OfficeLeaderboard } from '../store/leaderboard.svelte';
import { lookSeedOf } from './office-utils';

type Translate = (key: string, vars?: Record<string, string | number>) => string;

const ACTIVITY_WEEKS = 20;
const PODIUM_SIZE = 3;

function boardMessage(hasLoaded: boolean, hasFailed: boolean, emptyKey: string, translate: Translate): string {
  if (hasLoaded) return translate(emptyKey);

  return translate(hasFailed ? 'office.leaderboard.board_failed' : 'office.leaderboard.board_loading');
}

function xpLabel(xp: number, translate: Translate): string {
  return translate('office.leaderboard.board_xp', { xp: xp.toLocaleString('vi-VN') });
}

function peopleBoard(leaderboard: OfficeLeaderboard, translate: Translate): OfficeHonorBoardContent {
  const rows = leaderboard.top.map((entry) => {
    const label = xpLabel(entry.xp, translate);

    return {
      rank: entry.rank,
      title: entry.fullname,
      subtitle: entry.department,
      xpLabel: label,
      isHighlighted: entry.isViewer
    };
  });
  const isLoaded = leaderboard.weekly !== null;
  const message = boardMessage(isLoaded, leaderboard.hasWeeklyFailed, 'office.leaderboard.board_empty', translate);
  const title = translate('office.leaderboard.board_title');
  const periodLabel = translate('office.leaderboard.periods.week');

  return { title, periodLabel, rows, message };
}

function departmentBoard(leaderboard: OfficeLeaderboard, translate: Translate): OfficeHonorBoardContent {
  const rows = leaderboard.topDepartments.map((entry) => {
    const label = xpLabel(entry.xp, translate);
    const subtitle = entry.topMember
      ? translate('office.leaderboard.board_top_member', { name: entry.topMember.fullname, count: entry.memberCount })
      : translate('office.leaderboard.board_members', { count: entry.memberCount });

    return {
      rank: entry.rank,
      title: entry.name,
      subtitle,
      xpLabel: label,
      isHighlighted: entry.isViewerDepartment
    };
  });
  const isLoaded = leaderboard.weeklyDepartments !== null;
  const message = boardMessage(
    isLoaded,
    leaderboard.hasWeeklyDepartmentsFailed,
    'office.leaderboard.departments_board_empty',
    translate
  );
  const title = translate('office.leaderboard.departments_board_title');
  const periodLabel = translate('office.leaderboard.periods.week');

  return { title, periodLabel, rows, message };
}

/** What the honour corner shows for this week's rankings. */
export function honorContent(leaderboard: OfficeLeaderboard, translate: Translate): OfficeHonorContent {
  const podium = leaderboard.top.slice(0, PODIUM_SIZE).map((entry) => {
    const label = xpLabel(entry.xp, translate);

    return { rank: entry.rank, lookSeed: lookSeedOf(entry.profileId), name: entry.fullname, xpLabel: label };
  });
  const people = peopleBoard(leaderboard, translate);
  const departments = departmentBoard(leaderboard, translate);
  const title = translate('office.leaderboard.corner_title');
  const emptyPlaque = translate('office.leaderboard.podium_empty');

  return { title, leaderboard: people, departments, podium, emptyPlaque };
}

/** What the activity panel at the person's desk shows; `hasFailed` tells a failed load from one still running. */
/**
 * What the person's own monitor shows: the next open mission of today, lessons first, as the monitor opens it; a
 * finished plan; or an invitation to open their courses when there is no plan yet.
 */
export function deskScreenContent(today: OfficeToday | null, translate: Translate): OfficeDeskScreenContent {
  const missions = today?.missions ?? [];
  const progress = missions.length
    ? { done: missions.filter((mission) => mission.isDone).length, total: missions.length }
    : null;
  const open = missions.filter((mission) => !mission.isDone);
  const next = open.find((mission) => mission.targetType === 'lesson') ?? open[0];

  if (next) {
    const isLesson = next.targetType === 'lesson';
    const reason =
      next.kind === 'SKILL_PRACTICE' && next.skillName
        ? translate('office.today.reasons.skill_practice', { skill: next.skillName })
        : translate(`office.today.reasons.${next.kind.toLowerCase()}`);

    return {
      kicker: translate('office.desk_screen.next', { done: progress!.done, total: progress!.total }),
      title: next.title || translate('office.today.kinds.free_practice_title'),
      detail: `${reason} · ${translate('office.today.minutes', { minutes: next.estimatedMinutes })}`,
      action: translate(isLesson ? 'office.desk_screen.learn' : 'office.desk_screen.practise'),
      kind: isLesson ? 'lesson' : 'practice',
      progress
    };
  }

  if (missions.length) {
    return {
      kicker: translate('office.desk_screen.done_kicker'),
      title: translate('office.desk_screen.done_title'),
      detail: translate('office.desk_screen.done_detail'),
      action: translate('office.desk_screen.courses'),
      kind: 'done',
      progress
    };
  }

  return {
    kicker: translate('office.desk_screen.idle_kicker'),
    title: translate('office.desk_screen.idle_title'),
    detail: translate('office.desk_screen.idle_detail'),
    action: translate('office.desk_screen.courses'),
    kind: 'idle',
    progress: null
  };
}

export function activityContent(
  activity: LearningActivity | null,
  hasFailed: boolean,
  translate: Translate
): OfficeActivityContent {
  const title = translate('office.activity.title');
  const streakLabel = translate('office.activity.streak_label');
  if (!activity) {
    const message = translate(hasFailed ? 'office.activity.failed' : 'office.activity.loading');

    return { title, streak: 0, streakLabel, isActiveToday: false, activeDaysLabel: '', weeks: [], message };
  }

  const grid = buildHeatmapGrid(activity.days, officeBusinessDay(new Date()), ACTIVITY_WEEKS);
  const weeks = grid.weeks.map((week) => week.map((cell) => (cell.isFuture ? -1 : cell.level)));
  const activeDaysLabel = translate('office.activity.active_days', { days: activity.activeDays });

  return {
    title,
    streak: activity.streak.current,
    streakLabel,
    isActiveToday: activity.streak.isActiveToday,
    activeDaysLabel,
    weeks,
    message: null
  };
}
