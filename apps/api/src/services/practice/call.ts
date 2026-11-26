import {
  createPracticeCall,
  getPracticeCall,
  getPracticeLearner,
  getPracticeReviewerName,
  getPracticeScenario,
  getPracticeScenarioById,
  listPracticeCallsForOrganization,
  listPendingPracticeCallsForOrganization,
  completePracticeAssignment,
  listPracticeCallsForProfile,
  listReviewedPracticeCallsForProfile,
  updatePracticeCall,
  markPracticeFeedbackSeen,
  savePracticeCallReview
} from '@cio/db/queries/practice';
import { getEmployeeAccess, getUserOrgRolesMap, isInReportingLine } from '@cio/db/queries/organization';
import { getSkillEmployeeByProfile } from '@cio/db/queries/skills';
import { PRACTICE_PASS_LEVEL } from '@cio/utils/functions/practice-grade';
import type { TPracticeCall, TPracticeScenario } from '@cio/db/types';
import { db, type TxClient } from '@cio/db/drizzle';
import type {
  TPracticeCallReassign,
  TPracticeCallReview,
  TPracticeFeedback,
  TPracticePendingResultsQuery
} from '@cio/utils/validation/practice';
import { ROLE } from '@cio/utils/constants';
import { env } from '@cio/core/config/env';

import { AppError, ErrorCodes } from '@api/utils/errors';
import type { VoiceCallModelId } from '@cio/utils/agent-models';
import { enqueueCompressPracticeRecording } from '@cio/jobs';
import { getPracticeAiSettings } from './ai-settings';
import { assignPracticeRetake, canReassignPracticeCall } from './assignment';
import { evaluatePracticeCall, isPracticeModelConfigured } from './customer-agent';
import {
  getActivePracticeSession,
  isSpeechToTextConfigured,
  isTextToSpeechConfigured,
  MAX_CALL_DURATION_MS,
  takeCallRecording
} from './call-session';
import { getPracticeRecordingUrl, PRACTICE_RECORDING_CONTENT_TYPE, storePracticeRecording } from './recording';
import { TTS_VOICES } from './voice/tts-stream';
import { withPlaybackOffsets } from './transcript-playback';
import { draftReviewChecklist, validateReviewChecklist } from './review-checklist';
import {
  getCallSkillAssessment,
  getScenarioSkills,
  recordPracticeSkillGrades,
  recordReviewSkillLevels
} from '@api/services/skills/practice';

const HISTORY_LIMIT = 30;
const DAY_MS = 86_400_000;
const RESULTS_LIMIT = 200;
const PENDING_RESULTS_LIMIT = 25;
const COACHING_FEEDBACK_LIMIT = 20;

export interface PracticeViewer {
  userId: string;
  orgRoles: Record<string, number>;
  activeOrgId?: string;
}

function isTeamMember(orgRoles: Record<string, number>, orgId: string): boolean {
  const role = orgRoles[orgId];

  return role === ROLE.ADMIN || role === ROLE.TUTOR;
}

function toLearnerScenario(scenario: TPracticeScenario) {
  return {
    id: scenario.id,
    title: scenario.title,
    summary: scenario.summary,
    topic: scenario.topic,
    difficulty: scenario.difficulty,
    customerName: scenario.customerName,
    persona: scenario.persona,
    objective: scenario.objective,
    tip: scenario.tip
  };
}

async function toCallReview(call: TPracticeCall) {
  if (!call.reviewedAt) return null;

  const reviewerName = call.reviewedBy ? await getPracticeReviewerName(call.reviewedBy) : null;

  return {
    score: call.reviewScore,
    comment: call.reviewComment,
    playbackSeconds: call.reviewPlaybackSeconds,
    reviewerName,
    reviewedAt: call.reviewedAt
  };
}

async function recordingExpiry(call: TPracticeCall): Promise<string | null> {
  if (!call.recordingKey || !call.endedAt) return null;

  const { recordingDays } = await getPracticeAiSettings(call.organizationId);

  return new Date(Date.parse(call.endedAt) + recordingDays * DAY_MS).toISOString();
}

async function validateReviewPlayback(call: TPracticeCall, playbackSeconds: TPracticeCallReview['playbackSeconds']) {
  if (playbackSeconds == null) return;

  if (
    !call.endedAt ||
    call.durationSeconds === null ||
    !Number.isInteger(playbackSeconds) ||
    playbackSeconds < 0 ||
    playbackSeconds > call.durationSeconds
  ) {
    throw new AppError(
      'Playback moment is outside the call duration',
      ErrorCodes.VALIDATION_ERROR,
      400,
      'playbackSeconds'
    );
  }

  if (playbackSeconds === call.reviewPlaybackSeconds) return;

  const expiresAt = await recordingExpiry(call);
  if (
    !expiresAt ||
    Date.parse(expiresAt) <= Date.now() ||
    call.recordingDeletedAt ||
    !(await getPracticeRecordingUrl(call))
  ) {
    throw new AppError('Practice recording is unavailable', ErrorCodes.VALIDATION_ERROR, 400, 'playbackSeconds');
  }
}

/** Whether `viewer` manages the person who made the call, at any depth of the reporting line. */
async function managesCaller(call: TPracticeCall, viewer: PracticeViewer, transaction?: TxClient): Promise<boolean> {
  const access = await getEmployeeAccess(call.organizationId, viewer.userId, transaction);
  if (!access?.isManager || !access.employeeId) return false;

  const caller = await getSkillEmployeeByProfile(call.organizationId, call.profileId, transaction);

  return Boolean(caller && (await isInReportingLine(access.employeeId, caller.employeeId, transaction)));
}

/** L&D and admins review any call; a manager reviews the calls of their reporting line. Nobody reviews their own. */
async function canReviewCall(call: TPracticeCall, viewer: PracticeViewer, transaction?: TxClient): Promise<boolean> {
  if (call.profileId === viewer.userId) return false;
  if (isTeamMember(viewer.orgRoles, call.organizationId)) return true;

  return managesCaller(call, viewer, transaction);
}

async function toCallDetail(call: TPracticeCall, scenario: TPracticeScenario, viewer: PracticeViewer) {
  const learnerScenario = toLearnerScenario(scenario);
  const recordingUrl = await getPracticeRecordingUrl(call);
  const recordingExpiresAt = await recordingExpiry(call);
  const review = await toCallReview(call);
  const learner = await getPracticeLearner(call.profileId);
  const transcript = withPlaybackOffsets(call.transcript, call.startedAt, call.durationSeconds);
  const { skills, hasReviewSkillLevel } = await getCallSkillAssessment(call, scenario);
  const canReview = await canReviewCall(call, viewer);
  const checklistItems =
    canReview &&
    viewer.orgRoles[call.organizationId] !== undefined &&
    call.status === 'ENDED' &&
    scenario.organizationId === call.organizationId
      ? (call.reviewChecklist ?? draftReviewChecklist(scenario.evaluationCriteria))
      : [];
  const canReassignPractice = await canReassignPracticeCall(call, scenario, viewer, canReview);
  const feedbackReceipt =
    scenario.organizationId === call.organizationId ? await getFeedbackReceipt(call, viewer) : undefined;
  const hasQaReviewEvidence = Boolean(
    call.status === 'ENDED' &&
      call.reviewedBy &&
      call.reviewedBy !== call.profileId &&
      call.reviewedAt &&
      call.endedAt &&
      Date.parse(call.reviewedAt) >= Date.parse(call.endedAt) &&
      call.transcript.some(({ speaker }) => speaker === 'agent') &&
      (call.reviewScore !== null || hasReviewSkillLevel)
  );

  return {
    id: call.id,
    organizationId: call.organizationId,
    profileId: call.profileId,
    learner,
    status: call.status,
    transcript,
    score: call.score,
    passed: call.passed,
    passLevel: PRACTICE_PASS_LEVEL[scenario.difficulty as keyof typeof PRACTICE_PASS_LEVEL],
    canReview,
    canReassignPractice,
    feedback: call.feedback,
    startedAt: call.startedAt,
    endedAt: call.endedAt,
    durationSeconds: call.durationSeconds,
    recordingUrl,
    recordingContentType: call.recordingContentType,
    recordingExpiresAt,
    recordingDeletedAt: call.recordingDeletedAt,
    review,
    ...(checklistItems.length
      ? { reviewChecklist: { saved: call.reviewChecklist != null, items: checklistItems } }
      : {}),
    ...(feedbackReceipt ? { feedbackReceipt } : {}),
    hasQaReviewEvidence,
    skills,
    scenario: learnerScenario
  };
}

async function getFeedbackReceipt(call: TPracticeCall, viewer: PracticeViewer) {
  if (
    call.profileId !== viewer.userId ||
    call.organizationId !== viewer.activeOrgId ||
    call.status !== 'ENDED' ||
    !call.reviewedAt ||
    !call.reviewedBy ||
    call.reviewedBy === call.profileId
  )
    return undefined;

  if (!(await getEmployeeAccess(call.organizationId, viewer.userId))) return undefined;

  return { reviewedAt: call.reviewedAt, seen: call.feedbackSeenRevision === call.reviewedAt };
}

export async function acknowledgePracticeFeedback(orgId: string, userId: string, callId: string, reviewedAt: string) {
  const result = await markPracticeFeedbackSeen(orgId, userId, callId, reviewedAt);
  if (result.status === 'missing')
    throw new AppError('Practice call not found', ErrorCodes.PRACTICE_CALL_NOT_FOUND, 404);

  if (result.status === 'conflict') throw new AppError('Practice feedback has changed', ErrorCodes.CONFLICT, 409);

  return { reviewedAt: result.reviewedAt!, seen: true };
}

function assertPracticeModelConfigured(modelId: VoiceCallModelId) {
  if (!isPracticeModelConfigured(modelId)) {
    throw new AppError('AI is not configured for practice calls', ErrorCodes.PRACTICE_AI_NOT_CONFIGURED, 503);
  }
}

async function loadCallWithScenario(callId: string, transaction?: TxClient) {
  const call = await getPracticeCall(callId, transaction);
  if (!call) {
    throw new AppError('Practice call not found', ErrorCodes.PRACTICE_CALL_NOT_FOUND, 404);
  }

  const scenario = await getPracticeScenarioById(call.scenarioId, transaction);
  if (!scenario) {
    throw new AppError('Practice scenario not found', ErrorCodes.PRACTICE_SCENARIO_NOT_FOUND, 404);
  }

  return { call, scenario };
}

export async function getPracticeCapabilities(orgId: string) {
  const settings = await getPracticeAiSettings(orgId);
  const aiAvailable = isPracticeModelConfigured(settings.voiceCallModel);

  return {
    aiAvailable,
    speechToTextAvailable: isSpeechToTextConfigured(),
    textToSpeechAvailable: isTextToSpeechConfigured(),
    voices: [...TTS_VOICES],
    defaultVoice: settings.defaultVoice,
    maxDurationSeconds: MAX_CALL_DURATION_MS / 1000
  };
}

export async function startPracticeCall(orgId: string, viewer: PracticeViewer, scenarioId: string) {
  const settings = await getPracticeAiSettings(orgId);
  assertPracticeModelConfigured(settings.voiceCallModel);

  const scenario = await getPracticeScenario(orgId, scenarioId);
  const canUseDraft = isTeamMember(viewer.orgRoles, orgId);

  if (!scenario || (!scenario.isPublished && !canUseDraft)) {
    throw new AppError('Practice scenario not found', ErrorCodes.PRACTICE_SCENARIO_NOT_FOUND, 404);
  }

  const call = await createPracticeCall({ organizationId: orgId, scenarioId, profileId: viewer.userId });

  return toCallDetail(call, scenario, viewer);
}

export async function getPracticeCallDetail(callId: string, viewer: PracticeViewer) {
  const { call, scenario } = await loadCallWithScenario(callId);
  await assertCallVisible(call, viewer);

  return toCallDetail(call, scenario, viewer);
}

export async function reassignPracticeCall(orgId: string, callId: string, userId: string, data: TPracticeCallReassign) {
  const { call, scenario } = await loadCallWithScenario(callId);
  const orgRoles = await getUserOrgRolesMap(userId);
  const viewer = { userId, orgRoles };
  if (call.organizationId !== orgId || orgRoles[orgId] === undefined) {
    throw new AppError('Practice call not found', ErrorCodes.PRACTICE_CALL_NOT_FOUND, 404);
  }

  const access = await getEmployeeAccess(orgId, userId);
  const canReview = Boolean(access && (await canReviewCall(call, viewer)));

  return assignPracticeRetake(call, scenario, viewer, canReview, data);
}

/** The call and scenario a learner may stream audio into; throws unless the call is theirs and still running. */
export async function openPracticeCallStream(callId: string, userId: string) {
  const { call, scenario } = await loadCallWithScenario(callId);
  const settings = await getPracticeAiSettings(call.organizationId);
  assertPracticeModelConfigured(settings.voiceCallModel);

  if (call.profileId !== userId) {
    throw new AppError('Practice call not found', ErrorCodes.PRACTICE_CALL_NOT_FOUND, 404);
  }

  if (call.status !== 'ACTIVE') {
    throw new AppError('Practice call already ended', ErrorCodes.PRACTICE_CALL_ENDED, 409);
  }

  const voiceId = scenario.voiceId || settings.defaultVoice;

  return { call, scenario, voice: { model: settings.voiceCallModel, voiceId } };
}

async function gradeTranscript(scenario: TPracticeScenario, call: TPracticeCall): Promise<TPracticeFeedback | null> {
  const agentSpoke = call.transcript.some((turn) => turn.speaker === 'agent');
  if (!agentSpoke) return null;

  try {
    const { voiceCallModel } = await getPracticeAiSettings(call.organizationId);
    const skills = await getScenarioSkills(scenario);

    return await evaluatePracticeCall(scenario, call.transcript, voiceCallModel, skills);
  } catch (error) {
    console.error('practice call evaluation failed:', error);

    return null;
  }
}

async function saveRecording(call: TPracticeCall, durationSeconds: number): Promise<string | null> {
  const recording = takeCallRecording(call.id);
  if (!recording) return null;

  const wav = recording.toWav(durationSeconds);

  return storePracticeRecording(call, wav);
}

/** Hangs up the call, saves the final transcript and grades it. Ending an ended call returns it unchanged. */
export async function endPracticeCall(callId: string, viewer: PracticeViewer) {
  const { call, scenario } = await loadCallWithScenario(callId);

  if (call.profileId !== viewer.userId) {
    throw new AppError('Practice call not found', ErrorCodes.PRACTICE_CALL_NOT_FOUND, 404);
  }

  if (call.status === 'ENDED') return toCallDetail(call, scenario, viewer);

  const liveSession = getActivePracticeSession(callId);
  const transcript = liveSession ? await liveSession.finish() : call.transcript;

  const endedAt = new Date();
  const durationSeconds = Math.max(0, Math.round((endedAt.getTime() - Date.parse(call.startedAt)) / 1000));
  const finishedCall = { ...call, transcript };
  const recordingKey = await saveRecording(call, durationSeconds);
  const feedback = await gradeTranscript(scenario, finishedCall);
  const score = feedback?.score ?? null;
  const recordingFields = recordingKey ? { recordingKey, recordingContentType: PRACTICE_RECORDING_CONTENT_TYPE } : {};

  const updated = await updatePracticeCall(callId, {
    status: 'ENDED',
    transcript,
    endedAt: endedAt.toISOString(),
    durationSeconds,
    score,
    passed: feedback?.passed ?? null,
    feedback,
    ...recordingFields
  });

  if (!updated) {
    throw new AppError('Practice call not found', ErrorCodes.PRACTICE_CALL_NOT_FOUND, 404);
  }

  if (recordingKey) await queueRecordingCompression(callId, recordingKey);
  await recordSkillGrades(updated, scenario, feedback);

  return toCallDetail(updated, scenario, viewer);
}

/** Saves the call's skill levels and closes the person's assignment of the scenario when the call passed. */
async function recordSkillGrades(call: TPracticeCall, scenario: TPracticeScenario, feedback: TPracticeFeedback | null) {
  try {
    await recordPracticeSkillGrades(call, scenario, feedback);
    if (call.passed) await completePracticeAssignment(scenario.id, call.profileId, call.id);
  } catch (error) {
    console.error('practice skill grades could not be saved:', error);
  }
}

async function queueRecordingCompression(callId: string, sourceKey: string) {
  try {
    await enqueueCompressPracticeRecording({ callId, sourceKey });
  } catch (error) {
    console.error('practice recording compression could not be queued:', error);
  }
}

async function assertCallVisible(call: TPracticeCall, viewer: PracticeViewer) {
  if (call.profileId === viewer.userId || (await canReviewCall(call, viewer))) return;

  throw new AppError('Practice call not found', ErrorCodes.PRACTICE_CALL_NOT_FOUND, 404);
}

function assertCallEnded(call: TPracticeCall) {
  if (call.status !== 'ENDED') {
    throw new AppError('Practice call has not ended', ErrorCodes.PRACTICE_CALL_NOT_ENDED, 409);
  }
}

/** Grades an ended call again with AI, replacing its AI score and feedback. Throws when grading fails. */
export async function regradePracticeCall(callId: string, viewer: PracticeViewer) {
  const { call, scenario } = await loadCallWithScenario(callId);
  const { voiceCallModel } = await getPracticeAiSettings(call.organizationId);
  assertPracticeModelConfigured(voiceCallModel);

  await assertCallVisible(call, viewer);
  assertCallEnded(call);

  const feedback = await gradeTranscript(scenario, call);
  if (!feedback) {
    throw new AppError('Practice call could not be graded', ErrorCodes.PRACTICE_GRADING_FAILED, 502);
  }

  const updated = await updatePracticeCall(callId, {
    score: feedback.score,
    passed: feedback.passed ?? null,
    feedback
  });
  if (!updated) {
    throw new AppError('Practice call not found', ErrorCodes.PRACTICE_CALL_NOT_FOUND, 404);
  }

  await recordSkillGrades(updated, scenario, feedback);

  return toCallDetail(updated, scenario, viewer);
}

/** Saves a reviewer's score, comment and skill levels on an ended call they may review. */
export async function reviewPracticeCall(
  orgId: string,
  callId: string,
  viewer: PracticeViewer,
  review: TPracticeCallReview
) {
  const initial = await getPracticeCall(callId);
  if (!initial || initial.organizationId !== orgId || !(await canReviewCall(initial, viewer))) {
    throw new AppError('Practice call not found', ErrorCodes.PRACTICE_CALL_NOT_FOUND, 404);
  }

  assertCallEnded(initial);
  await validateReviewPlayback(initial, review.playbackSeconds);

  const { updated, scenario } = await db.transaction(async (transaction) => {
    const { call, scenario } = await loadCallWithScenario(callId, transaction);
    const reviewerId = viewer.userId;

    if (call.organizationId !== orgId || !(await canReviewCall(call, viewer, transaction))) {
      throw new AppError('Practice call not found', ErrorCodes.PRACTICE_CALL_NOT_FOUND, 404);
    }

    assertCallEnded(call);
    if (
      review.playbackSeconds != null &&
      (call.recordingKey !== initial.recordingKey ||
        call.recordingDeletedAt !== initial.recordingDeletedAt ||
        call.endedAt !== initial.endedAt ||
        call.durationSeconds !== initial.durationSeconds ||
        call.reviewPlaybackSeconds !== initial.reviewPlaybackSeconds)
    ) {
      throw new AppError('Practice playback has changed', ErrorCodes.VALIDATION_ERROR, 400, 'playbackSeconds');
    }

    let checklist;
    if (review.checklist !== undefined) {
      if (viewer.orgRoles[orgId] === undefined || scenario.organizationId !== call.organizationId) {
        throw new AppError('Practice call not found', ErrorCodes.PRACTICE_CALL_NOT_FOUND, 404);
      }

      const canonical = call.reviewChecklist ?? draftReviewChecklist(scenario.evaluationCriteria);
      checklist = validateReviewChecklist(canonical, review.checklist);
    }

    await recordReviewSkillLevels(call, scenario, reviewerId, review.skillLevels, review.comment, transaction);

    const updated = await savePracticeCallReview(
      callId,
      {
        reviewScore: review.score,
        reviewComment: review.comment,
        ...(review.playbackSeconds !== undefined ? { reviewPlaybackSeconds: review.playbackSeconds } : {}),
        ...(checklist !== undefined ? { reviewChecklist: checklist } : {}),
        reviewedBy: reviewerId
      },
      transaction
    );
    if (!updated) {
      throw new AppError('Practice call not found', ErrorCodes.PRACTICE_CALL_NOT_FOUND, 404);
    }

    return { updated, scenario };
  });

  return toCallDetail(updated, scenario, viewer);
}

export async function listMyPracticeCalls(orgId: string, userId: string) {
  return listPracticeCallsForProfile(orgId, userId, HISTORY_LIMIT);
}

export async function listMyCoachingFeedback(orgId: string, userId: string, page: number) {
  if (!(await getEmployeeAccess(orgId, userId)))
    throw new AppError('Organization access denied', ErrorCodes.UNAUTHORIZED, 403);

  return listReviewedPracticeCallsForProfile(orgId, userId, page, COACHING_FEEDBACK_LIMIT);
}

export async function listOrganizationPracticeCalls(orgId: string) {
  return listPracticeCallsForOrganization(orgId, RESULTS_LIMIT);
}

export async function listPendingOrganizationPracticeCalls(
  orgId: string,
  page: number,
  filters: Omit<TPracticePendingResultsQuery, 'page'>
) {
  return listPendingPracticeCallsForOrganization(orgId, page, PENDING_RESULTS_LIMIT, filters);
}
