import { and, asc, eq, inArray, lte, sql } from 'drizzle-orm';

import * as schema from '@db/schema';
import { db, type DbOrTxClient } from '@db/drizzle';
import type { TOfficeReviewAiSet, TOfficeReviewCard, TOfficeReviewSession } from '@db/types';

/** The course of an exercise: its own, or for older exercises the course of the lesson they sit in. */
const EXERCISE_COURSE_SQL = sql`COALESCE(e.course_id, (SELECT l.course_id FROM ${schema.lesson} l WHERE l.id = e.lesson_id))`;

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
  session: { organizationId: string; profileId: string; businessDay: string; itemKeys: string[] },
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
  itemKey: string,
  dbClient: DbOrTxClient = db
): Promise<TOfficeReviewCard | null> {
  const [row] = await dbClient
    .select()
    .from(schema.officeReviewCard)
    .where(
      and(
        eq(schema.officeReviewCard.organizationId, organizationId),
        eq(schema.officeReviewCard.profileId, profileId),
        eq(schema.officeReviewCard.itemKey, itemKey)
      )
    )
    .limit(1);

  return row ?? null;
}

export async function saveOfficeReviewCard(
  card: Pick<
    TOfficeReviewCard,
    'organizationId' | 'profileId' | 'itemKey' | 'questionId' | 'box' | 'dueDay' | 'correctCount' | 'wrongCount'
  >,
  dbClient: DbOrTxClient = db
): Promise<void> {
  const {
    organizationId: _organizationId,
    profileId: _profileId,
    itemKey: _itemKey,
    questionId: _questionId,
    ...progress
  } = card;
  await dbClient
    .insert(schema.officeReviewCard)
    .values(card)
    .onConflictDoUpdate({
      target: [
        schema.officeReviewCard.organizationId,
        schema.officeReviewCard.profileId,
        schema.officeReviewCard.itemKey
      ],
      set: { ...progress, lastReviewedAt: new Date().toISOString() }
    });
}

/**
 * Checkable questions the person can review and has never reviewed, as `q:<id>` keys: those of exercises in the
 * organization's courses that the person has submitted at least once. A question needs two options and a right one.
 */
export async function listNewOfficeReviewQuestionKeys(
  organizationId: string,
  profileId: string,
  questionTypes: readonly number[],
  limit: number,
  dbClient: DbOrTxClient = db
): Promise<string[]> {
  const rows = await dbClient.execute<{ key: string }>(sql`
    SELECT 'q:' || q.id AS key
    FROM ${schema.question} q
    JOIN ${schema.exercise} e ON e.id = q.exercise_id
    JOIN ${schema.course} c ON c.id = ${EXERCISE_COURSE_SQL}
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
        WHERE rc.organization_id = ${organizationId} AND rc.profile_id = ${profileId} AND rc.item_key = 'q:' || q.id
      )
    ORDER BY q.id
    LIMIT ${limit}
  `);

  return [...rows].map((row) => row.key);
}

/**
 * AI questions the person can review and has never reviewed, as `ai:<set>:<n>` keys: those written for lessons of
 * the organization that the person has completed.
 */
export async function listNewOfficeAiReviewKeys(
  organizationId: string,
  profileId: string,
  limit: number,
  dbClient: DbOrTxClient = db
): Promise<string[]> {
  const rows = await dbClient.execute<{ key: string }>(sql`
    SELECT 'ai:' || s.id || ':' || (item.ordinality - 1) AS key
    FROM ${schema.officeReviewAiSet} s
    CROSS JOIN LATERAL jsonb_array_elements(s.questions) WITH ORDINALITY AS item(value, ordinality)
    WHERE s.organization_id = ${organizationId}
      AND s.status = 'READY'
      AND EXISTS (
        SELECT 1 FROM ${schema.lessonCompletion} lc
        WHERE lc.lesson_id = s.lesson_id AND lc.profile_id = ${profileId} AND lc.is_complete
      )
      AND NOT EXISTS (
        SELECT 1 FROM ${schema.officeReviewCard} rc
        WHERE rc.organization_id = ${organizationId}
          AND rc.profile_id = ${profileId}
          AND rc.item_key = 'ai:' || s.id || ':' || (item.ordinality - 1)
      )
    ORDER BY s.created_at, item.ordinality
    LIMIT ${limit}
  `);

  return [...rows].map((row) => row.key);
}

/** The lesson's video assets: entries of its `videos` list that carry an asset id. */
const LESSON_VIDEO_ASSETS_SQL = sql`jsonb_array_elements(CASE WHEN jsonb_typeof(l.videos) = 'array' THEN l.videos ELSE '[]'::jsonb END) video`;

/** When the lesson's text, any translation or any video transcript last changed. */
const LESSON_CONTENT_CHANGED_AT_SQL = sql`GREATEST(
  l.updated_at,
  (SELECT max(ll.updated_at) FROM ${schema.lessonLanguage} ll WHERE ll.lesson_id = l.id),
  (SELECT max(mt.updated_at) FROM ${LESSON_VIDEO_ASSETS_SQL}
    JOIN ${schema.mediaTranscript} mt ON mt.asset_id::text = video->>'assetId')
)`;

/**
 * Whether a lesson's AI question set may be (re)written: it failed over a day ago, its writer died while it was
 * pending, or it had no usable text and the lesson changed since.
 */
function isAiSetReclaimableSql(set: string) {
  const setRef = sql.raw(set);

  return sql`(
    (${setRef}.status = 'FAILED' AND ${setRef}.updated_at < now() - interval '1 day')
    OR (${setRef}.status = 'PENDING' AND ${setRef}.updated_at < now() - interval '15 minutes')
    OR (${setRef}.status = 'EMPTY' AND ${LESSON_CONTENT_CHANGED_AT_SQL} > ${setRef}.updated_at)
  )`;
}

/**
 * Lessons of the organization the person has completed whose AI questions are missing or may be rewritten, with
 * their text: the translation in `locale` (else the longest one, else the note) followed by the transcripts of
 * the lesson's videos.
 */
export async function listOfficeLessonsForAiReview(
  organizationId: string,
  profileId: string,
  locale: string,
  limit: number,
  dbClient: DbOrTxClient = db
): Promise<{ lessonId: string; title: string; content: string; transcript: string }[]> {
  const rows = await dbClient.execute<{
    lessonId: string;
    title: string;
    content: string | null;
    transcript: string | null;
  }>(sql`
    SELECT l.id AS "lessonId", l.title,
      COALESCE(
        (SELECT ll.content FROM ${schema.lessonLanguage} ll
          WHERE ll.lesson_id = l.id AND ll.content IS NOT NULL
          ORDER BY (ll.locale::text = ${locale}) DESC, length(ll.content) DESC LIMIT 1),
        l.note
      ) AS content,
      (SELECT string_agg(mt.text, chr(10) || chr(10)) FROM ${LESSON_VIDEO_ASSETS_SQL}
        JOIN ${schema.mediaTranscript} mt
          ON mt.asset_id::text = video->>'assetId' AND mt.organization_id = ${organizationId}) AS transcript
    FROM ${schema.lessonCompletion} lc
    JOIN ${schema.lesson} l ON l.id = lc.lesson_id
    JOIN ${schema.course} c ON c.id = l.course_id
    JOIN ${schema.group} g ON g.id = c.group_id
    WHERE lc.profile_id = ${profileId}
      AND lc.is_complete
      AND g.organization_id = ${organizationId}
      AND NOT EXISTS (
        SELECT 1 FROM ${schema.officeReviewAiSet} s
        WHERE s.organization_id = ${organizationId}
          AND s.lesson_id = l.id
          AND NOT ${isAiSetReclaimableSql('s')}
      )
    ORDER BY lc.updated_at DESC NULLS LAST
    LIMIT ${limit}
  `);

  return [...rows].map((row) => ({
    lessonId: row.lessonId,
    title: row.title,
    content: row.content ?? '',
    transcript: row.transcript ?? ''
  }));
}

/**
 * Claims a lesson for writing its AI questions, so two requests never write them twice. Returns the set's id, or
 * null when another request already holds it or it is done.
 */
export async function claimOfficeReviewAiSet(
  organizationId: string,
  lessonId: string,
  dbClient: DbOrTxClient = db
): Promise<string | null> {
  const rows = await dbClient.execute<{ id: string }>(sql`
    INSERT INTO ${schema.officeReviewAiSet} (organization_id, lesson_id, status)
    VALUES (${organizationId}, ${lessonId}, 'PENDING')
    ON CONFLICT (organization_id, lesson_id) DO UPDATE
      SET status = 'PENDING', updated_at = now()
      WHERE EXISTS (
        SELECT 1 FROM ${schema.lesson} l
        WHERE l.id = office_review_ai_set.lesson_id AND ${isAiSetReclaimableSql('office_review_ai_set')}
      )
    RETURNING id
  `);

  return [...rows][0]?.id ?? null;
}

export async function finishOfficeReviewAiSet(
  id: string,
  data: Pick<TOfficeReviewAiSet, 'status' | 'questions' | 'model'>,
  dbClient: DbOrTxClient = db
): Promise<void> {
  await dbClient
    .update(schema.officeReviewAiSet)
    .set({ ...data, updatedAt: new Date().toISOString() })
    .where(eq(schema.officeReviewAiSet.id, id));
}

/** The exercise questions with their options and where they come from; `isCorrect` must not be sent before an answer. */
export async function listOfficeReviewExerciseQuestions(questionIds: number[], dbClient: DbOrTxClient = db) {
  if (!questionIds.length) return [];

  const [questions, options] = await Promise.all([
    dbClient
      .select({
        id: schema.question.id,
        title: schema.question.title,
        typeId: schema.question.questionTypeId,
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

  return questions.map((question) => ({
    ...question,
    options: options.filter((option) => option.questionId === question.id)
  }));
}

/** AI question sets with the title of their lesson. */
export async function listOfficeReviewAiSets(setIds: string[], dbClient: DbOrTxClient = db) {
  if (!setIds.length) return [];

  return dbClient
    .select({
      id: schema.officeReviewAiSet.id,
      questions: schema.officeReviewAiSet.questions,
      lessonTitle: schema.lesson.title
    })
    .from(schema.officeReviewAiSet)
    .innerJoin(schema.lesson, eq(schema.lesson.id, schema.officeReviewAiSet.lessonId))
    .where(and(inArray(schema.officeReviewAiSet.id, setIds), eq(schema.officeReviewAiSet.status, 'READY')));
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
