import {
  listPracticeCallsByIds,
  listPracticeScenarioProgress,
  listPublishedPracticeScenarios
} from '@cio/db/queries/practice';
import {
  getJobRole,
  getSkillEmployeeByProfile,
  listCoursesForSkills,
  listScenarioSkillIds,
  listSkillRatings,
  listSkills
} from '@cio/db/queries/skills';
import type { TPracticeCall } from '@cio/db/types';
import { pickPracticeRecommendations, type PracticeDifficulty } from '@cio/utils/functions/practice-grade';
import { isSkillProven, skillJourneyStatus, skillLevelValidUntil } from '@cio/utils/functions/skill-journey';
import { SKILL_PRACTICE_DIFFICULTY_CAP } from '@cio/utils/functions/skill-level';
import { requiredForRole, roleReadiness } from '@cio/utils/functions/skill-readiness';
import { SKILL_VERIFIED_SOURCES, type TSkillRatingSource } from '@cio/utils/validation/skills';

import { getPracticeRecordingUrl } from '@api/services/practice/recording';
import { AppError, ErrorCodes } from '@api/utils/errors';
import { publicSkill, summarizeRatingRows, type SkillRatingRow } from './profile';

const RECENT_PASS_DAYS = 7;
const DAY_MS = 86_400_000;

type CallRating = SkillRatingRow & { practiceCallId: string };

function isVerifiedCallRating(rating: SkillRatingRow): rating is CallRating {
  return rating.practiceCallId !== null && SKILL_VERIFIED_SOURCES.includes(rating.source as TSkillRatingSource);
}

/** One rating per call, newest call first; a reviewer's rating of a call replaces the AI's. */
function strongestRatingPerCall(ratings: SkillRatingRow[]): CallRating[] {
  const byCall = new Map<string, CallRating>();

  for (const rating of ratings.filter(isVerifiedCallRating)) {
    const kept = byCall.get(rating.practiceCallId);
    if (!kept || (kept.source !== 'REVIEW' && rating.source === 'REVIEW')) byCall.set(rating.practiceCallId, rating);
  }

  return [...byCall.values()].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

function toEvidence(rating: CallRating, call: TPracticeCall | undefined, recordingUrl: string | null) {
  const assessment = call?.feedback?.skills?.find((entry) => entry.skillId === rating.skillId);

  return {
    callId: rating.practiceCallId,
    scenarioTitle: rating.scenarioTitle,
    level: rating.level,
    source: rating.source as TSkillRatingSource,
    createdAt: rating.createdAt,
    ratedByName: rating.source === 'REVIEW' ? rating.ratedByName : null,
    comment: rating.comment,
    quote: assessment?.evidence ?? '',
    betterLine: assessment?.betterLine ?? '',
    recordingUrl
  };
}

/**
 * One person's standing against one job role: each skill the role is judged on with its level, status and the
 * calls that prove it, the role's practice scenarios with the person's own progress, courses that build those
 * skills, and the single call to make next. Throws 404 for a person without an employee record or an unknown role.
 */
export async function getRoleJourney(orgId: string, profileId: string, jobRoleId: string) {
  const employee = await getSkillEmployeeByProfile(orgId, profileId);
  if (!employee) throw new AppError('Skill profile not found', ErrorCodes.SKILL_PROFILE_NOT_FOUND, 404);

  const role = await getJobRole(orgId, jobRoleId);
  if (!role) throw new AppError('Job role not found', ErrorCodes.JOB_ROLE_NOT_FOUND, 404);

  const skills = await listSkills(orgId);
  const skillById = new Map(skills.map((skill) => [skill.id, skill]));
  const required = requiredForRole(role.skills.filter((roleSkill) => skillById.has(roleSkill.skillId)));
  const requiredIds = required.map((roleSkill) => roleSkill.skillId);

  const [ratings, publishedScenarios, progress, courses] = await Promise.all([
    listSkillRatings(orgId, [profileId], requiredIds),
    listPublishedPracticeScenarios(orgId),
    listPracticeScenarioProgress(orgId, profileId),
    listCoursesForSkills(orgId, requiredIds)
  ]);

  const standings = required.map((roleSkill) => {
    const skillRatings = ratings.filter((rating) => rating.skillId === roleSkill.skillId);
    const summary = summarizeRatingRows(skillRatings);
    const callRatings = strongestRatingPerCall(skillRatings);
    const latest = callRatings[0] ?? null;
    const first = callRatings.length > 1 ? callRatings[callRatings.length - 1] : null;

    return {
      roleSkill,
      summary,
      status: skillJourneyStatus(summary, roleSkill.targetLevel),
      validUntil: skillLevelValidUntil(summary),
      latest,
      first
    };
  });

  const evidenceCallIds = [
    ...new Set(
      standings.flatMap(({ latest, first }) => [latest, first]).flatMap((rating) => rating?.practiceCallId ?? [])
    )
  ];
  const evidenceCalls = await listPracticeCallsByIds(orgId, profileId, evidenceCallIds);
  const callById = new Map(evidenceCalls.map((call) => [call.id, call]));
  const recordingUrls = await Promise.all(evidenceCalls.map((call) => getPracticeRecordingUrl(call)));
  const recordingUrlByCall = new Map(evidenceCalls.map((call, index) => [call.id, recordingUrls[index]]));

  function evidenceOf(rating: CallRating | null) {
    if (!rating) return null;

    return toEvidence(
      rating,
      callById.get(rating.practiceCallId),
      recordingUrlByCall.get(rating.practiceCallId) ?? null
    );
  }

  const journeySkills = standings.map(({ roleSkill, summary, status, validUntil, latest, first }) => ({
    skill: publicSkill(skillById.get(roleSkill.skillId)!),
    isCore: roleSkill.isCore,
    targetLevel: roleSkill.targetLevel,
    level: summary.level,
    source: summary.source,
    status,
    validUntil,
    evidence: { latest: evidenceOf(latest), first: evidenceOf(first) }
  }));

  const scenarioSkillIds = await listScenarioSkillIds(publishedScenarios.map((scenario) => scenario.id));
  const progressByScenario = new Map(progress.map((row) => [row.scenarioId, row]));
  const scenarios = publishedScenarios
    .map((scenario) => {
      const own = progressByScenario.get(scenario.id);
      const difficulty = scenario.difficulty as PracticeDifficulty;

      return {
        id: scenario.id,
        title: scenario.title,
        summary: scenario.summary,
        customerName: scenario.customerName,
        difficulty,
        maxLevel: SKILL_PRACTICE_DIFFICULTY_CAP[difficulty],
        skillIds: (scenarioSkillIds.get(scenario.id) ?? []).filter((skillId) => requiredIds.includes(skillId)),
        attempts: own?.attempts ?? 0,
        bestScore: own?.bestScore ?? null,
        passed: Boolean(own?.lastPassedAt)
      };
    })
    .filter((scenario) => scenario.skillIds.length > 0);

  const recentCutoff = Date.now() - RECENT_PASS_DAYS * DAY_MS;
  const passedRecently = new Set(
    progress
      .filter((row) => row.lastPassedAt && Date.parse(row.lastPassedAt) >= recentCutoff)
      .map((row) => row.scenarioId)
  );
  const unprovenGaps = journeySkills
    .filter((entry) => !isSkillProven(entry.status))
    .map((entry) => ({
      skillId: entry.skill.id,
      level: entry.status === 'UNVERIFIED' ? null : entry.level,
      targetLevel: entry.targetLevel
    }));
  const [nextPractice] = pickPracticeRecommendations(unprovenGaps, scenarios, passedRecently, 1);
  const soonestExpiring = journeySkills
    .filter((entry) => entry.status === 'EXPIRING')
    .sort((a, b) => Date.parse(a.validUntil ?? '') - Date.parse(b.validUntil ?? ''))
    .map((entry) => ({
      skillId: entry.skill.id,
      scenarioId: scenarios.find(
        (scenario) => scenario.skillIds.includes(entry.skill.id) && scenario.maxLevel >= entry.targetLevel
      )?.id
    }))
    .find((renewal) => renewal.scenarioId);

  let nextAction: { kind: 'PRACTICE' | 'RENEW'; scenarioId: string; skillId: string } | null = null;
  if (nextPractice) {
    nextAction = { kind: 'PRACTICE', ...nextPractice };
  } else if (soonestExpiring?.scenarioId) {
    nextAction = { kind: 'RENEW', scenarioId: soonestExpiring.scenarioId, skillId: soonestExpiring.skillId };
  }

  return {
    role: {
      id: role.id,
      name: role.name,
      description: role.description,
      imageUrl: role.imageUrl,
      salaryMin: role.salaryMin,
      salaryMax: role.salaryMax,
      jdFileKey: role.jdFileKey,
      jdFileName: role.jdFileName
    },
    isCurrent: employee.jobRoleId === role.id,
    readiness: roleReadiness(journeySkills),
    skills: journeySkills,
    nextAction,
    scenarios,
    courses: courses.map((course) => ({
      id: course.id,
      title: course.title,
      skillId: course.skillId,
      level: course.level
    }))
  };
}
