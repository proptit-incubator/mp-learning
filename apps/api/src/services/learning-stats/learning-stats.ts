import {
  getLearningJoinedAt,
  listLearnerXp,
  listLearningDepartments,
  listLearningActivityDays,
  listRecentLearningDays
} from '@cio/db/queries/learning-stats';
import {
  LEARNING_ACTIVITY_WINDOW_DAYS,
  LEARNING_STREAK_HISTORY_DAYS,
  learningDaysInclusive,
  learningPeriodStartDay,
  rankDepartments,
  rankLearners,
  shiftLearningDay,
  type LearningLeaderboardPeriod
} from '@cio/utils/functions/learning-leaderboard';
import { getOrgOfficeSettings, listOfficeStreakProtectionsOf } from '@cio/db/queries/office';
import { officeStreak } from '@cio/utils/functions/office-journey';
import { officeBusinessDay } from '@cio/utils/functions/office-rewards';

import { protectOfficeStreak } from '@api/services/office/streak';

/**
 * The days streak freezes covered for the person. With MP Office on, this first spends a freeze on a missed day
 * when that keeps the streak alive, so the streak here always matches the one in the office.
 */
async function protectedDaysOf(organizationId: string, profileId: string, today: string): Promise<string[]> {
  const office = await getOrgOfficeSettings(organizationId);
  if (!office?.enabled) return [];

  const { protections } = await protectOfficeStreak(organizationId, profileId, today);

  return protections.map((protection) => protection.businessDay);
}

/**
 * The signed-in person's learning in the organization: when they joined, how many days they learned, their streak
 * (weekends are rest days, as in MP Office) and the activity count of each day of the last year.
 */
export async function getLearningActivity(organizationId: string, profileId: string) {
  const today = officeBusinessDay(new Date());
  const [activityDays, joinedAtInstant, protectedDays] = await Promise.all([
    listLearningActivityDays(organizationId, profileId),
    getLearningJoinedAt(organizationId, profileId),
    protectedDaysOf(organizationId, profileId, today)
  ]);
  const streak = officeStreak(
    activityDays.map((activity) => activity.day),
    today,
    [0, 6],
    protectedDays
  );
  const windowStart = shiftLearningDay(today, 1 - LEARNING_ACTIVITY_WINDOW_DAYS);
  const memberSince = joinedAtInstant ? officeBusinessDay(joinedAtInstant) : null;
  const firstActiveDay = activityDays[0]?.day ?? null;
  const joinedAt = [memberSince, firstActiveDay].filter((day) => day !== null).sort()[0] ?? null;
  const daysSinceJoined = joinedAt ? learningDaysInclusive(joinedAt, today) : 0;

  return {
    joinedAt,
    daysSinceJoined,
    activeDays: activityDays.length,
    streak: { current: streak.current, longest: streak.longest, isActiveToday: streak.hasLearnedToday },
    days: activityDays.filter((activity) => activity.day >= windowStart && activity.day <= today)
  };
}

/**
 * The organization's learners, or one department's when `departmentId` is given, ranked by MP Office EXP earned in
 * the period: the top `limit` of them and the signed-in person's own entry wherever they rank. Entries carry a name,
 * avatar, department, EXP and what earned it only.
 */
export async function getLearningLeaderboard(
  organizationId: string,
  viewerProfileId: string,
  period: LearningLeaderboardPeriod,
  limit: number,
  departmentId: string | null
) {
  const today = officeBusinessDay(new Date());
  const earned = await listLearnerXp(organizationId, learningPeriodStartDay(period, today), departmentId);
  const ranked = rankLearners(earned);
  const top = ranked.slice(0, limit);
  const viewerRanked = ranked.find((learner) => learner.profileId === viewerProfileId) ?? null;
  const shown = viewerRanked && viewerRanked.rank > limit ? [...top, viewerRanked] : top;
  const streakSince = shiftLearningDay(today, -LEARNING_STREAK_HISTORY_DAYS);
  const shownIds = shown.map((learner) => learner.profileId);
  const [recentDays, protections] = await Promise.all([
    listRecentLearningDays(organizationId, shownIds, streakSince),
    listOfficeStreakProtectionsOf(organizationId, shownIds, streakSince)
  ]);
  const daysByProfile = Map.groupBy(recentDays, (row) => row.profileId);
  const protectedByProfile = Map.groupBy(protections, (row) => row.profileId);
  const toEntry = (learner: (typeof ranked)[number]) => {
    const learnerDays = daysByProfile.get(learner.profileId) ?? [];
    const streak = officeStreak(
      learnerDays.map((row) => row.day),
      today,
      [0, 6],
      (protectedByProfile.get(learner.profileId) ?? []).map((row) => row.day)
    );

    return {
      rank: learner.rank,
      profileId: learner.profileId,
      fullname: learner.fullname,
      avatarUrl: learner.avatarUrl,
      department: learner.department,
      xp: learner.xp,
      lessonsCompleted: learner.lessonsCompleted,
      practiceCalls: learner.practiceCalls,
      missionsCompleted: learner.missionsCompleted,
      streak: streak.current,
      isViewer: learner.profileId === viewerProfileId
    };
  };

  return {
    period,
    departmentId,
    entries: top.map(toEntry),
    viewer: viewerRanked ? toEntry(viewerRanked) : null
  };
}

/**
 * Every department with active employees ranked by the MP Office EXP its people earned in the period, with how many
 * of them earned EXP and who earned most. Employees without a department are left out.
 */
export async function getDepartmentLeaderboard(
  organizationId: string,
  viewerProfileId: string,
  period: LearningLeaderboardPeriod
) {
  const today = officeBusinessDay(new Date());
  const [earned, departments] = await Promise.all([
    listLearnerXp(organizationId, learningPeriodStartDay(period, today)),
    listLearningDepartments(organizationId, viewerProfileId)
  ]);
  const ranked = rankDepartments(departments, rankLearners(earned));

  return {
    period,
    entries: ranked.map((department) => ({
      rank: department.rank,
      departmentId: department.departmentId,
      name: department.name,
      xp: department.xp,
      memberCount: department.memberCount,
      rankedMembers: department.rankedMembers,
      topMember: department.topMember,
      isViewerDepartment: department.isViewerDepartment
    }))
  };
}
