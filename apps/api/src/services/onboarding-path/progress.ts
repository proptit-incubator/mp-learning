import { listEnrollmentProgress, type EnrollmentState } from '@cio/db/queries/course/enrollment';
import type { listOnboardingPathItems } from '@cio/db/queries/onboarding-path';
import { listSkillRatings } from '@cio/db/queries/skills';
import { isSkillProven, skillJourneyStatus, type SkillJourneyStatus } from '@cio/utils/functions/skill-journey';

import { summarizeRatingRows, type SkillRatingRow } from '@api/services/skills/profile';

export type OnboardingPathItemRow = Awaited<ReturnType<typeof listOnboardingPathItems>>[number];

export interface OnboardingPathLearner {
  employeeId: string;
  profileId: string | null;
}

export interface OnboardingItemStandingDetail {
  isDone: boolean;
  isStarted: boolean;
  enrollmentState: EnrollmentState | null;
  progressPercent: number;
  level: number | null;
  skillStatus: SkillJourneyStatus | null;
}

const DONE_ENROLLMENT_STATES: EnrollmentState[] = ['completed', 'waived'];
const STARTED_ENROLLMENT_STATES: EnrollmentState[] = ['in_progress', 'completed', 'expired', 'waived'];

/** Items a learner can act on: courses still live and not templates, skills still in the library. */
export function isLiveOnboardingItem(item: OnboardingPathItemRow): boolean {
  if (item.kind === 'COURSE') return item.courseStatus === 'ACTIVE' && item.courseIsTemplate === false;

  return item.skillStatus === 'ACTIVE';
}

/**
 * Loads enrollments and skill ratings for every learner and item at once and returns a lookup of where one learner
 * stands on one item. A course counts as done when completed or waived; a skill when its level meets the target
 * from a verified source, as on the role journey.
 */
export async function loadOnboardingStandings(
  orgId: string,
  items: OnboardingPathItemRow[],
  learners: OnboardingPathLearner[]
) {
  const courseIds = [...new Set(items.flatMap((item) => (item.courseId ? [item.courseId] : [])))];
  const skillIds = [...new Set(items.flatMap((item) => (item.skillId ? [item.skillId] : [])))];
  const employeeIds = learners.map((learner) => learner.employeeId);
  const profileIds = learners.flatMap((learner) => (learner.profileId ? [learner.profileId] : []));

  const [enrollments, ratings] = await Promise.all([
    listEnrollmentProgress(employeeIds, courseIds),
    skillIds.length ? listSkillRatings(orgId, profileIds, skillIds) : Promise.resolve([])
  ]);

  const enrollmentByKey = new Map(enrollments.map((row) => [`${row.employeeId}:${row.courseId}`, row]));
  const ratingsByKey = new Map<string, SkillRatingRow[]>();
  for (const rating of ratings) {
    const key = `${rating.profileId}:${rating.skillId}`;
    ratingsByKey.set(key, [...(ratingsByKey.get(key) ?? []), rating]);
  }

  return function standingOf(
    learner: OnboardingPathLearner,
    item: OnboardingPathItemRow
  ): OnboardingItemStandingDetail {
    if (item.kind === 'COURSE') {
      const enrollment = enrollmentByKey.get(`${learner.employeeId}:${item.courseId}`);
      const state = enrollment?.state ?? null;
      const progressPercent = enrollment?.progressPercent ?? 0;

      return {
        isDone: state !== null && DONE_ENROLLMENT_STATES.includes(state),
        isStarted: progressPercent > 0 || (state !== null && STARTED_ENROLLMENT_STATES.includes(state)),
        enrollmentState: state,
        progressPercent,
        level: null,
        skillStatus: null
      };
    }

    const summary = summarizeRatingRows(ratingsByKey.get(`${learner.profileId}:${item.skillId}`) ?? []);
    const skillStatus = skillJourneyStatus(summary, item.targetLevel ?? 1);

    return {
      isDone: isSkillProven(skillStatus),
      isStarted: summary.level !== null,
      enrollmentState: null,
      progressPercent: 0,
      level: summary.level,
      skillStatus
    };
  };
}
