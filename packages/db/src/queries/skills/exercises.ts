import type { TNewSkillExercise, TNewSkillRating, TSkillExerciseAttempt } from '@db/types';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';

import * as schema from '@db/schema';
import { db } from '@db/drizzle';
import { courseLearningMembershipSql } from '@db/queries/course/library';
import { insertSkillRatings } from './skills';

export type SkillExerciseValues = Pick<
  TNewSkillExercise,
  'title' | 'description' | 'level' | 'passPercent' | 'status' | 'questions'
>;

export type SkillExerciseAttemptResult = Pick<TSkillExerciseAttempt, 'status' | 'feedback' | 'score' | 'passed'>;

/** Exercises of one skill, newest first, optionally only those in `statuses`. */
export async function listSkillExercises(orgId: string, skillId: string, statuses?: string[]) {
  return db
    .select()
    .from(schema.skillExercise)
    .where(
      and(
        eq(schema.skillExercise.organizationId, orgId),
        eq(schema.skillExercise.skillId, skillId),
        statuses?.length ? inArray(schema.skillExercise.status, statuses) : undefined
      )
    )
    .orderBy(asc(schema.skillExercise.level), desc(schema.skillExercise.createdAt));
}

export async function getSkillExercise(orgId: string, exerciseId: string) {
  const [row] = await db
    .select()
    .from(schema.skillExercise)
    .where(and(eq(schema.skillExercise.organizationId, orgId), eq(schema.skillExercise.id, exerciseId)))
    .limit(1);

  return row ?? null;
}

export async function insertSkillExercise(
  orgId: string,
  skillId: string,
  createdBy: string,
  values: SkillExerciseValues
) {
  const [row] = await db
    .insert(schema.skillExercise)
    .values({ organizationId: orgId, skillId, createdBy, ...values })
    .returning();

  return row;
}

export async function updateSkillExercise(orgId: string, exerciseId: string, values: Partial<SkillExerciseValues>) {
  const [row] = await db
    .update(schema.skillExercise)
    .set({ ...values, updatedAt: new Date().toISOString() })
    .where(and(eq(schema.skillExercise.organizationId, orgId), eq(schema.skillExercise.id, exerciseId)))
    .returning();

  return row ?? null;
}

export async function deleteSkillExercise(orgId: string, exerciseId: string) {
  const [row] = await db
    .delete(schema.skillExercise)
    .where(and(eq(schema.skillExercise.organizationId, orgId), eq(schema.skillExercise.id, exerciseId)))
    .returning({ id: schema.skillExercise.id });

  return Boolean(row);
}

/** Starts an attempt in GRADING with the learner's answers. */
export async function insertSkillExerciseAttempt(
  orgId: string,
  exerciseId: string,
  profileId: string,
  answers: TSkillExerciseAttempt['answers']
) {
  const [row] = await db
    .insert(schema.skillExerciseAttempt)
    .values({ organizationId: orgId, skillExerciseId: exerciseId, profileId, answers })
    .returning();

  return row;
}

/** Stores an attempt's grading result and, in the same transaction, the skill ratings it earned. */
export async function finishSkillExerciseAttempt(
  attemptId: string,
  result: SkillExerciseAttemptResult,
  ratings: TNewSkillRating[]
) {
  return db.transaction(async (tx) => {
    const [attempt] = await tx
      .update(schema.skillExerciseAttempt)
      .set({ ...result, gradedAt: new Date().toISOString() })
      .where(eq(schema.skillExerciseAttempt.id, attemptId))
      .returning();
    await insertSkillRatings(ratings, tx);

    return attempt;
  });
}

/** One person's attempts at one exercise, newest first. */
export async function listSkillExerciseAttempts(profileId: string, exerciseId: string) {
  return db
    .select()
    .from(schema.skillExerciseAttempt)
    .where(
      and(
        eq(schema.skillExerciseAttempt.profileId, profileId),
        eq(schema.skillExerciseAttempt.skillExerciseId, exerciseId)
      )
    )
    .orderBy(desc(schema.skillExerciseAttempt.createdAt));
}

/** Per exercise: how many graded attempts one person made, their best score, and whether any passed. */
export async function listSkillExerciseProgress(profileId: string, exerciseIds: string[]) {
  if (!exerciseIds.length) return [];

  return db
    .select({
      exerciseId: schema.skillExerciseAttempt.skillExerciseId,
      attempts: sql<number>`count(*)::int`,
      bestScore: sql<number | null>`max(${schema.skillExerciseAttempt.score})`,
      passed: sql<boolean>`coalesce(bool_or(${schema.skillExerciseAttempt.passed}), false)`
    })
    .from(schema.skillExerciseAttempt)
    .where(
      and(
        eq(schema.skillExerciseAttempt.profileId, profileId),
        inArray(schema.skillExerciseAttempt.skillExerciseId, exerciseIds),
        eq(schema.skillExerciseAttempt.status, 'GRADED')
      )
    )
    .groupBy(schema.skillExerciseAttempt.skillExerciseId);
}

/** Published, non-template courses of `orgId` that build the skill, with whether `profileId` is learning each. */
export async function listSkillCoursesForLearner(orgId: string, skillId: string, profileId: string) {
  return db
    .select({
      id: schema.course.id,
      title: schema.course.title,
      logo: schema.course.logo,
      level: schema.courseSkill.level,
      isEnrolled: courseLearningMembershipSql(profileId)
    })
    .from(schema.courseSkill)
    .innerJoin(schema.course, eq(schema.course.id, schema.courseSkill.courseId))
    .innerJoin(schema.group, eq(schema.group.id, schema.course.groupId))
    .where(
      and(
        eq(schema.courseSkill.skillId, skillId),
        eq(schema.group.organizationId, orgId),
        eq(schema.course.status, 'ACTIVE'),
        eq(schema.course.isPublished, true),
        eq(schema.course.isTemplate, false)
      )
    )
    .orderBy(asc(schema.courseSkill.level), asc(schema.course.title));
}
