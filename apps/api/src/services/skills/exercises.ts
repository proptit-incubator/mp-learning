import {
  deleteSkillExercise,
  finishSkillExerciseAttempt,
  getSkill,
  getSkillExercise,
  insertSkillExercise,
  insertSkillExerciseAttempt,
  listSkillExerciseAttempts,
  listSkillExercises,
  updateSkillExercise
} from '@cio/db/queries/skills';
import type { TSkillExercise, TSkillExerciseAttempt } from '@cio/db/types';
import { assertAiEnabled } from '@cio/core/services/agent/usage';
import { capLearningLevel } from '@cio/utils/functions/skill-level';
import { gradeChoiceQuestions, scoreSkillExercise } from '@cio/utils/functions/skill-exercise-score';
import type {
  TSkillExerciseAnswers,
  TSkillExerciseAttemptStatus,
  TSkillExerciseCreate,
  TSkillExerciseDraftRequest,
  TSkillExerciseFeedback,
  TSkillExerciseStatus,
  TSkillExerciseUpdate
} from '@cio/utils/validation/skills';

import { AppError, ErrorCodes } from '@api/utils/errors';
import { draftExerciseQuestions, gradeEssayAnswers } from './exercise-grader';
import { getOrganizationSkill } from './library';

function exerciseNotFound(): never {
  throw new AppError('Skill exercise not found', ErrorCodes.SKILL_EXERCISE_NOT_FOUND, 404);
}

function assertPublishable(status: string, questionCount: number) {
  if (status === 'PUBLISHED' && questionCount === 0) {
    throw new AppError('Add a question before publishing', ErrorCodes.SKILL_EXERCISE_EMPTY, 400, 'questions');
  }
}

/** An exercise as a learner sees it before submitting: no correct options, no rubrics. */
export function learnerSkillExercise(exercise: TSkillExercise) {
  return {
    id: exercise.id,
    skillId: exercise.skillId,
    title: exercise.title,
    description: exercise.description,
    level: exercise.level,
    passPercent: exercise.passPercent,
    questions: exercise.questions.map(({ correctOptionIds: _correct, rubric: _rubric, ...question }) => question)
  };
}

function learnerAttempt(attempt: TSkillExerciseAttempt) {
  return {
    id: attempt.id,
    status: attempt.status as TSkillExerciseAttemptStatus,
    score: attempt.score,
    passed: attempt.passed,
    answers: attempt.answers,
    feedback: attempt.feedback,
    createdAt: attempt.createdAt,
    gradedAt: attempt.gradedAt
  };
}

function managedSkillExercise(exercise: TSkillExercise) {
  return { ...exercise, status: exercise.status as TSkillExerciseStatus };
}

export async function listManagedSkillExercises(orgId: string, skillId: string) {
  await getOrganizationSkill(orgId, skillId);
  const exercises = await listSkillExercises(orgId, skillId);

  return exercises.map(managedSkillExercise);
}

export async function getManagedSkillExercise(orgId: string, exerciseId: string) {
  const exercise = await getSkillExercise(orgId, exerciseId);
  if (!exercise) exerciseNotFound();

  return managedSkillExercise(exercise);
}

export async function createManagedSkillExercise(
  orgId: string,
  actorId: string,
  skillId: string,
  data: TSkillExerciseCreate
) {
  await getOrganizationSkill(orgId, skillId);
  assertPublishable(data.status, data.questions.length);
  const exercise = await insertSkillExercise(orgId, skillId, actorId, data);

  return managedSkillExercise(exercise);
}

export async function updateManagedSkillExercise(orgId: string, exerciseId: string, data: TSkillExerciseUpdate) {
  const current = await getSkillExercise(orgId, exerciseId);
  if (!current) exerciseNotFound();

  const status = data.status ?? current.status;
  const questionCount = (data.questions ?? current.questions).length;
  assertPublishable(status, questionCount);
  const exercise = await updateSkillExercise(orgId, exerciseId, data);
  if (!exercise) exerciseNotFound();

  return managedSkillExercise(exercise);
}

export async function deleteManagedSkillExercise(orgId: string, exerciseId: string) {
  const deleted = await deleteSkillExercise(orgId, exerciseId);
  if (!deleted) exerciseNotFound();

  return { id: exerciseId };
}

/** Drafts questions for one level of a skill with AI. Throws 502 when the model fails. */
export async function draftSkillExerciseQuestions(orgId: string, skillId: string, request: TSkillExerciseDraftRequest) {
  const skill = await getOrganizationSkill(orgId, skillId);

  try {
    return await draftExerciseQuestions(skill, request);
  } catch (error) {
    if (error instanceof AppError) throw error;

    console.error('skill exercise draft failed:', error);
    throw new AppError('AI could not draft questions', ErrorCodes.SKILL_DRAFT_FAILED, 502);
  }
}

/** A published exercise of an active skill, or 404. */
async function getPublishedExercise(orgId: string, exerciseId: string) {
  const exercise = await getSkillExercise(orgId, exerciseId);
  if (!exercise || exercise.status !== 'PUBLISHED') exerciseNotFound();

  const skill = await getSkill(orgId, exercise.skillId);
  if (!skill || skill.status !== 'ACTIVE') exerciseNotFound();

  return { exercise, skill };
}

/** The exercise as the learner sees it, its skill, and the learner's attempts at it, newest first. */
export async function getMySkillExerciseAttempts(orgId: string, profileId: string, exerciseId: string) {
  const { exercise, skill } = await getPublishedExercise(orgId, exerciseId);
  const attempts = await listSkillExerciseAttempts(profileId, exerciseId);

  return {
    skill: { id: skill.id, name: skill.name, icon: skill.icon },
    exercise: learnerSkillExercise(exercise),
    attempts: attempts.map(learnerAttempt)
  };
}

/**
 * Grades a learner's answers: choice questions exactly, essays with AI. A pass records an EXERCISE skill rating at
 * the exercise level, capped for learning activity. When the AI grader fails, the attempt ends FAILED without a
 * score or rating.
 */
export async function submitSkillExerciseAttempt(
  orgId: string,
  profileId: string,
  exerciseId: string,
  answers: TSkillExerciseAnswers
) {
  const { exercise, skill } = await getPublishedExercise(orgId, exerciseId);
  const hasEssay = exercise.questions.some((question) => question.type === 'ESSAY');
  if (hasEssay) await assertAiEnabled(orgId);

  const knownAnswers: TSkillExerciseAnswers = Object.fromEntries(
    exercise.questions.flatMap((question) => (question.id in answers ? [[question.id, answers[question.id]]] : []))
  );
  const attempt = await insertSkillExerciseAttempt(orgId, exerciseId, profileId, knownAnswers);
  const choiceFeedback = gradeChoiceQuestions(exercise.questions, knownAnswers);

  let essayFeedback: TSkillExerciseFeedback = {};
  try {
    essayFeedback = hasEssay ? await gradeEssayAnswers(skill, exercise, knownAnswers) : {};
  } catch (error) {
    console.error('skill exercise grading failed:', error);
    const failed = await finishSkillExerciseAttempt(
      attempt.id,
      { status: 'FAILED', feedback: choiceFeedback, score: null, passed: null },
      []
    );

    return learnerAttempt(failed);
  }

  const feedback = { ...choiceFeedback, ...essayFeedback };
  const { score, passed } = scoreSkillExercise(exercise.questions, feedback, exercise.passPercent);
  const ratings = passed
    ? [
        {
          organizationId: orgId,
          profileId,
          skillId: exercise.skillId,
          level: capLearningLevel(exercise.level),
          source: 'EXERCISE',
          skillExerciseAttemptId: attempt.id
        }
      ]
    : [];
  const graded = await finishSkillExerciseAttempt(attempt.id, { status: 'GRADED', feedback, score, passed }, ratings);

  return learnerAttempt(graded);
}
