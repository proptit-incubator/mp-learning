import { and, asc, eq, inArray, lte, sql } from 'drizzle-orm';

import * as schema from '@db/schema';
import { db, type DbOrTxClient } from '@db/drizzle';
import type { TOfficeReviewCard, TOfficeReviewSession } from '@db/types';

function sessionOf(organizationId: string, profileId: string, businessDay: string) {
  return and(
    eq(schema.officeReviewSession.organizationId, organizationId),
    eq(schema.officeReviewSession.profileId, profileId),
    eq(schema.officeReviewSession.businessDay, businessDay)
  );
}

export async function getOfficeReviewSession(
  organizationId: string,
  profileId: string,
  businessDay: string,
  dbClient: DbOrTxClient = db
): Promise<TOfficeReviewSession | null> {
  const [row] = await dbClient
    .select()
    .from(schema.officeReviewSession)
    .where(sessionOf(organizationId, profileId, businessDay))
    .limit(1);

  return row ?? null;
}

/** Locks one day's review session for the caller's transaction, so two answers cannot overwrite each other. */
export async function lockOfficeReviewSession(
  organizationId: string,
  profileId: string,
  businessDay: string,
  transaction: DbOrTxClient
): Promise<TOfficeReviewSession | null> {
  const [row] = await transaction
    .select()
    .from(schema.officeReviewSession)
    .where(sessionOf(organizationId, profileId, businessDay))
    .limit(1)
    .for('update');

  return row ?? null;
}

/** Stores the day's questions unless the day already has them; returns the session the day ends up with. */
export async function insertOfficeReviewSession(
  session: { organizationId: string; profileId: string; businessDay: string; questionIds: number[] },
  dbClient: DbOrTxClient = db
): Promise<TOfficeReviewSession | null> {
  await dbClient.insert(schema.officeReviewSession).values(session).onConflictDoNothing();

  return getOfficeReviewSession(session.organizationId, session.profileId, session.businessDay, dbClient);
}

export async function updateOfficeReviewSession(
  id: string,
  data: Pick<TOfficeReviewSession, 'answers' | 'completedAt'>,
  dbClient: DbOrTxClient = db
): Promise<void> {
  await dbClient.update(schema.officeReviewSession).set(data).where(eq(schema.officeReviewSession.id, id));
}

/** The person's cards that are due on or before `businessDay`. */
export async function listDueOfficeReviewCards(
  organizationId: string,
  profileId: string,
  businessDay: string,
  dbClient: DbOrTxClient = db
): Promise<TOfficeReviewCard[]> {
  return dbClient
    .select()
    .from(schema.officeReviewCard)
    .where(
      and(
        eq(schema.officeReviewCard.organizationId, organizationId),
        eq(schema.officeReviewCard.profileId, profileId),
        lte(schema.officeReviewCard.dueDay, businessDay)
      )
    )
    .orderBy(asc(schema.officeReviewCard.dueDay));
}

export async function getOfficeReviewCard(
  organizationId: string,
  profileId: string,
  questionId: number,
  dbClient: DbOrTxClient = db
): Promise<TOfficeReviewCard | null> {
  const [row] = await dbClient
    .select()
    .from(schema.officeReviewCard)
    .where(
      and(
        eq(schema.officeReviewCard.organizationId, organizationId),
        eq(schema.officeReviewCard.profileId, profileId),
        eq(schema.officeReviewCard.questionId, questionId)
      )
    )
    .limit(1);

  return row ?? null;
}

export async function saveOfficeReviewCard(
  card: Pick<
    TOfficeReviewCard,
    'organizationId' | 'profileId' | 'questionId' | 'box' | 'dueDay' | 'correctCount' | 'wrongCount'
  >,
  dbClient: DbOrTxClient = db
): Promise<void> {
  const { organizationId: _organizationId, profileId: _profileId, questionId: _questionId, ...progress } = card;
  await dbClient
    .insert(schema.officeReviewCard)
    .values(card)
    .onConflictDoUpdate({
      target: [
        schema.officeReviewCard.organizationId,
        schema.officeReviewCard.profileId,
        schema.officeReviewCard.questionId
      ],
      set: { ...progress, lastReviewedAt: new Date().toISOString() }
    });
}

/**
 * Checkable questions the person can review and has never reviewed: those of exercises in the organization's
 * courses that the person has submitted at least once. A question needs at least two options and one correct one.
 */
export async function listNewOfficeReviewQuestionIds(
  organizationId: string,
  profileId: string,
  questionTypes: readonly number[],
  limit: number,
  dbClient: DbOrTxClient = db
): Promise<number[]> {
  const rows = await dbClient.execute<{ id: number }>(sql`
    SELECT q.id
    FROM ${schema.question} q
    JOIN ${schema.exercise} e ON e.id = q.exercise_id
    JOIN ${schema.course} c ON c.id = COALESCE(e.course_id, (SELECT l.course_id FROM ${schema.lesson} l WHERE l.id = e.lesson_id))
    JOIN ${schema.group} g ON g.id = c.group_id
    WHERE g.organization_id = ${organizationId}
      AND q.question_type_id IN ${questionTypes}
      AND EXISTS (
        SELECT 1 FROM ${schema.submission} s
        JOIN ${schema.groupmember} gm ON gm.id = s.submitted_by
        WHERE s.exercise_id = e.id AND gm.profile_id = ${profileId}
      )
      AND (SELECT count(*) FROM ${schema.option} o WHERE o.question_id = q.id) >= 2
      AND EXISTS (SELECT 1 FROM ${schema.option} o WHERE o.question_id = q.id AND o.is_correct)
      AND NOT EXISTS (
        SELECT 1 FROM ${schema.officeReviewCard} rc
        WHERE rc.organization_id = ${organizationId} AND rc.profile_id = ${profileId} AND rc.question_id = q.id
      )
    ORDER BY q.id
    LIMIT ${limit}
  `);

  return [...rows].map((row) => Number(row.id));
}

/** The questions with their options, in the order asked; `isCorrect` must never be sent before an answer. */
export async function listOfficeReviewQuestions(questionIds: number[], dbClient: DbOrTxClient = db) {
  if (!questionIds.length) return [];

  const [questions, options] = await Promise.all([
    dbClient
      .select({
        id: schema.question.id,
        title: schema.question.title,
        typeId: schema.question.questionTypeId,
        exerciseTitle: schema.exercise.title,
        courseTitle: schema.course.title
      })
      .from(schema.question)
      .innerJoin(schema.exercise, eq(schema.exercise.id, schema.question.exerciseId))
      .leftJoin(schema.lesson, eq(schema.lesson.id, schema.exercise.lessonId))
      .innerJoin(
        schema.course,
        sql`${schema.course.id} = COALESCE(${schema.exercise.courseId}, ${schema.lesson.courseId})`
      )
      .where(inArray(schema.question.id, questionIds)),
    dbClient
      .select({
        id: schema.option.id,
        questionId: schema.option.questionId,
        label: schema.option.label,
        isCorrect: schema.option.isCorrect
      })
      .from(schema.option)
      .where(inArray(schema.option.questionId, questionIds))
      .orderBy(asc(schema.option.id))
  ]);

  return questionIds.flatMap((questionId) => {
    const question = questions.find((row) => row.id === questionId);
    if (!question) return [];

    return [{ ...question, options: options.filter((option) => option.questionId === questionId) }];
  });
}

/** Whether the person finished the quick review of a day, with the organization it belongs to. */
export async function getOfficeReviewSource(
  organizationId: string,
  profileId: string,
  businessDay: string,
  dbClient: DbOrTxClient = db
) {
  const session = await getOfficeReviewSession(organizationId, profileId, businessDay, dbClient);

  return session?.completedAt ? { completedAt: session.completedAt } : null;
}
