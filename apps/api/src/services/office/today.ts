import { annotateCourseContentWithProgression } from '@cio/core/services/course/progression';
import { getCourseContentItems } from '@cio/db/queries/course/content';
import {
  getCourseById,
  getCourseProgress,
  getEnrolledCourses,
  type TStudentCourse
} from '@cio/db/queries/course/course';
import {
  getLatestOfficeCoachCall,
  getOfficeProfile,
  insertOfficeDailyMissions,
  listOfficeDailyMissions,
  listOfficeRewardedLessonIds
} from '@cio/db/queries/office';
import { listScenariosForSkills } from '@cio/db/queries/skills';
import { ContentType } from '@cio/utils/constants';
import { flattenNavigableItems } from '@cio/utils/functions/course-progression';
import { officeBuddyCue, planOfficeMissions, type OfficeMissionCandidate } from '@cio/utils/functions/office-journey';
import { OFFICE_DEFAULT_REWARD_RULES, officeBusinessDay, officeCoinForXp } from '@cio/utils/functions/office-rewards';
import type { PracticeDifficulty } from '@cio/utils/functions/practice-grade';
import { SKILL_PRACTICE_DIFFICULTY_CAP } from '@cio/utils/functions/skill-level';

import { getPracticeHome } from '@api/services/practice/home';

import { getOwnSkillProfile, skillStandingOf } from './passport';
import { assertOfficeEnabled } from './settings';
import { getOfficeStreakState } from './streak';

const LESSON_COURSE_LIMIT = 3;
const LESSON_MINUTES = 10;
const PRACTICE_MINUTES = 8;
const DAY_MS = 86_400_000;
const COACH_CALL_DAYS = 14;
const RETRY_CALL_DAYS = 3;
const EMPTY_PLAN_RETRY_MS = 10 * 60_000;
const EMPTY_PLAN_MEMORY_LIMIT = 5000;

/** People with nothing to plan today, so a reopened panel does not redo the whole search every time. */
const emptyPlanUntil = new Map<string, number>();

function byUrgency(left: TStudentCourse, right: TStudentCourse): number {
  const dueOf = (course: TStudentCourse) =>
    course.enrollment?.dueDate ? Date.parse(course.enrollment.dueDate) : Number.MAX_SAFE_INTEGER;
  const assignedOf = (course: TStudentCourse) => (course.enrollment?.kind === 'ASSIGNED' ? 0 : 1);

  return assignedOf(left) - assignedOf(right) || dueOf(left) - dueOf(right);
}

/** The first lesson of a course the learner has not completed and is allowed to open, or null. */
async function nextLessonOf(
  courseId: string,
  profileId: string,
  rewardedLessonIds: ReadonlySet<string>
): Promise<{ id: string; title: string } | null> {
  const [courseRow, progress, contentRows] = await Promise.all([
    getCourseById(courseId),
    getCourseProgress(courseId, profileId),
    getCourseContentItems(courseId, profileId)
  ]);
  const course = courseRow[0];
  if (!course) return null;

  const annotated = await annotateCourseContentWithProgression({
    courseId,
    profileId,
    roleId: progress.roleId,
    progressionMode: course.metadata?.progressionMode ?? 'free',
    contentRows,
    isContentGroupingEnabled: true
  });
  const next = flattenNavigableItems(annotated).find(
    (item) =>
      item.type === ContentType.Lesson &&
      !item.isComplete &&
      item.accessible !== false &&
      !rewardedLessonIds.has(item.id)
  );

  return next ? { id: next.id, title: next.title } : null;
}

async function lessonCandidates(organizationId: string, profileId: string): Promise<OfficeMissionCandidate[]> {
  const [courses, rewardedLessonIds] = await Promise.all([
    getEnrolledCourses({ orgId: organizationId, profileId }),
    listOfficeRewardedLessonIds(organizationId, profileId)
  ]);
  const unfinished = courses
    .filter((course) => course.progressRate < course.lessonCount)
    .sort(byUrgency)
    .slice(0, LESSON_COURSE_LIMIT);
  const lessons = await Promise.all(unfinished.map((course) => nextLessonOf(course.id, profileId, rewardedLessonIds)));

  return lessons.flatMap((lesson, index) =>
    lesson
      ? [
          {
            kind: 'CONTINUE_COURSE' as const,
            targetType: 'lesson' as const,
            targetId: lesson.id,
            courseId: unfinished[index].id,
            title: lesson.title,
            skillName: null,
            estimatedMinutes: LESSON_MINUTES
          }
        ]
      : []
  );
}

/** The last graded call of the past few days, as a mission to try again, when it did not pass. */
async function retryCandidates(organizationId: string, profileId: string): Promise<OfficeMissionCandidate[]> {
  const since = new Date(Date.now() - RETRY_CALL_DAYS * DAY_MS).toISOString();
  const lastCall = await getLatestOfficeCoachCall(organizationId, profileId, since);
  if (!lastCall || lastCall.passed !== false) return [];

  return [
    {
      kind: 'RETRY_CALL',
      targetType: 'practice_scenario',
      targetId: lastCall.scenarioId,
      courseId: null,
      title: lastCall.scenarioTitle,
      skillName: null,
      estimatedMinutes: PRACTICE_MINUTES
    }
  ];
}

/**
 * Practice for each skill the person has proven whose evidence is about to lapse, on a scenario hard enough to rate
 * the skill at its target again.
 */
async function refreshCandidates(organizationId: string, profileId: string): Promise<OfficeMissionCandidate[]> {
  const skillProfile = await getOwnSkillProfile(organizationId, profileId);
  const expiring = (skillProfile?.skills ?? []).filter(
    (entry) => entry.targetLevel !== null && skillStandingOf(entry).status === 'EXPIRING'
  );
  const scenarios = await listScenariosForSkills(
    organizationId,
    expiring.map((entry) => entry.skill.id)
  );
  const capOf = (difficulty: string) => SKILL_PRACTICE_DIFFICULTY_CAP[difficulty as PracticeDifficulty] ?? 0;

  return expiring.flatMap((entry) => {
    const [scenario] = scenarios
      .filter((candidate) => candidate.skillId === entry.skill.id && capOf(candidate.difficulty) >= entry.targetLevel!)
      .sort((a, b) => capOf(a.difficulty) - capOf(b.difficulty));

    return scenario
      ? [
          {
            kind: 'REFRESH_SKILL' as const,
            targetType: 'practice_scenario' as const,
            targetId: scenario.id,
            courseId: null,
            title: scenario.title,
            skillName: entry.skill.name,
            estimatedMinutes: PRACTICE_MINUTES
          }
        ]
      : [];
  });
}

/**
 * Everything real the person could usefully do today: assigned practice, practice for skill gaps, a retry of a call
 * that did not pass, practice to keep proven skills from lapsing, next lessons.
 */
async function missionCandidates(organizationId: string, profileId: string): Promise<OfficeMissionCandidate[]> {
  const [practice, lessons, retries, refreshes] = await Promise.all([
    getPracticeHome(organizationId, profileId),
    lessonCandidates(organizationId, profileId),
    retryCandidates(organizationId, profileId),
    refreshCandidates(organizationId, profileId)
  ]);
  const scenarioTitle = new Map(practice.scenarios.map((scenario) => [scenario.id, scenario.title]));
  const practiceMission = (kind: OfficeMissionCandidate['kind'], scenarioId: string, skillName: string | null) => ({
    kind,
    targetType: 'practice_scenario' as const,
    targetId: scenarioId,
    courseId: null,
    title: scenarioTitle.get(scenarioId) ?? '',
    skillName,
    estimatedMinutes: PRACTICE_MINUTES
  });
  const assigned = practice.assignments.map((assignment) =>
    practiceMission('ASSIGNED_PRACTICE', assignment.scenarioId, null)
  );
  const forSkills = practice.recommendations.map((pick) =>
    practiceMission('SKILL_PRACTICE', pick.scenarioId, pick.skillName)
  );
  const free: OfficeMissionCandidate[] = practice.scenarios.length
    ? [
        {
          kind: 'FREE_PRACTICE',
          targetType: 'practice_any',
          targetId: null,
          courseId: null,
          title: '',
          skillName: null,
          estimatedMinutes: PRACTICE_MINUTES
        }
      ]
    : [];

  const published = new Set(practice.scenarios.map((scenario) => scenario.id));
  const openRetries = retries.filter((mission) => published.has(mission.targetId!));
  const openRefreshes = refreshes.filter((mission) => published.has(mission.targetId!));

  return [...assigned, ...forSkills, ...openRetries, ...openRefreshes, ...lessons, ...free];
}

async function ensureDailyMissions(organizationId: string, profileId: string, businessDay: string) {
  const stored = await listOfficeDailyMissions(organizationId, profileId, businessDay);
  if (stored.length) return stored;

  const emptyKey = `${organizationId}:${profileId}:${businessDay}`;
  if ((emptyPlanUntil.get(emptyKey) ?? 0) > Date.now()) return [];

  const plan = planOfficeMissions(await missionCandidates(organizationId, profileId));
  if (!plan.length) {
    if (emptyPlanUntil.size >= EMPTY_PLAN_MEMORY_LIMIT) emptyPlanUntil.clear();
    emptyPlanUntil.set(emptyKey, Date.now() + EMPTY_PLAN_RETRY_MS);

    return [];
  }

  await insertOfficeDailyMissions(
    plan.map((mission, slot) => ({ ...mission, organizationId, profileId, businessDay, slot }))
  );

  return listOfficeDailyMissions(organizationId, profileId, businessDay);
}

function rewardOf(xp: number) {
  return { xp, coin: officeCoinForXp(xp, OFFICE_DEFAULT_REWARD_RULES.coinRate) };
}

/**
 * The person's day in MP Office: today's missions, fixed once the day's plan is first asked for, the learning
 * streak, and the cue for what MP Buddy says first.
 */
export async function getOfficeToday(organizationId: string, profileId: string) {
  await assertOfficeEnabled(organizationId);

  const now = new Date();
  const businessDay = officeBusinessDay(now);
  const coachSince = new Date(now.getTime() - COACH_CALL_DAYS * DAY_MS).toISOString();
  const profile = await getOfficeProfile(organizationId, profileId);
  const [missions, streakState, lastCall] = await Promise.all([
    ensureDailyMissions(organizationId, profileId, businessDay),
    getOfficeStreakState(organizationId, profileId, profile?.streakFreezes ?? 0),
    getLatestOfficeCoachCall(organizationId, profileId, coachSince)
  ]);
  const { streak, freezes } = streakState;
  const isPlanDone = missions.length > 0 && missions.every((mission) => mission.status === 'DONE');

  return {
    businessDay,
    cue: officeBuddyCue(missions, streak),
    streak,
    freezes,
    lastCall: lastCall
      ? {
          callId: lastCall.callId,
          scenarioId: lastCall.scenarioId,
          scenarioTitle: lastCall.scenarioTitle,
          score: lastCall.score,
          passed: lastCall.passed === true,
          improvement: lastCall.improvement
        }
      : null,
    missions: missions.map((mission) => ({
      id: mission.id,
      kind: mission.kind,
      targetType: mission.targetType,
      targetId: mission.targetId,
      courseId: mission.courseId,
      title: mission.title,
      skillName: mission.skillName,
      estimatedMinutes: mission.estimatedMinutes,
      isDone: mission.status === 'DONE'
    })),
    missionReward: rewardOf(OFFICE_DEFAULT_REWARD_RULES.xp.MISSION_COMPLETED),
    planReward: { ...rewardOf(OFFICE_DEFAULT_REWARD_RULES.xp.DAILY_PLAN_COMPLETED), isEarned: isPlanDone }
  };
}
