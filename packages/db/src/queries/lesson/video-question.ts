import * as schema from '@db/schema';

import type { TLessonVideoQuestion, TLessonVideoQuestionResponse, TNewLessonVideoQuestion } from '@db/types';
import { and, asc, db, eq, inArray, notInArray, sql, type DbOrTxClient } from '@db/drizzle';

export type LessonVideoQuestionDraft = Pick<
  TNewLessonVideoQuestion,
  'atSeconds' | 'prompt' | 'options' | 'explanation'
> & {
  id?: string;
};

function describeError(error: unknown) {
  return error instanceof Error ? error.message : 'Unknown error';
}

export async function listLessonVideoQuestions(
  lessonId: string,
  dbClient: DbOrTxClient = db
): Promise<TLessonVideoQuestion[]> {
  try {
    return await dbClient
      .select()
      .from(schema.lessonVideoQuestion)
      .where(eq(schema.lessonVideoQuestion.lessonId, lessonId))
      .orderBy(asc(schema.lessonVideoQuestion.assetId), asc(schema.lessonVideoQuestion.atSeconds));
  } catch (error) {
    console.error('listLessonVideoQuestions error:', error);
    throw new Error(`Failed to list video questions for lesson "${lessonId}": ${describeError(error)}`);
  }
}

export async function listLessonVideoQuestionsByLessonIds(
  lessonIds: string[],
  dbClient: DbOrTxClient = db
): Promise<TLessonVideoQuestion[]> {
  if (lessonIds.length === 0) return [];

  try {
    return await dbClient
      .select()
      .from(schema.lessonVideoQuestion)
      .where(inArray(schema.lessonVideoQuestion.lessonId, lessonIds))
      .orderBy(asc(schema.lessonVideoQuestion.assetId), asc(schema.lessonVideoQuestion.atSeconds));
  } catch (error) {
    console.error('listLessonVideoQuestionsByLessonIds error:', error);
    throw new Error(`Failed to list video questions for lessons: ${describeError(error)}`);
  }
}

export async function listLessonVideoQuestionsForAsset(
  lessonId: string,
  assetId: string,
  dbClient: DbOrTxClient = db
): Promise<TLessonVideoQuestion[]> {
  try {
    return await dbClient
      .select()
      .from(schema.lessonVideoQuestion)
      .where(and(eq(schema.lessonVideoQuestion.lessonId, lessonId), eq(schema.lessonVideoQuestion.assetId, assetId)))
      .orderBy(asc(schema.lessonVideoQuestion.atSeconds));
  } catch (error) {
    console.error('listLessonVideoQuestionsForAsset error:', error);
    throw new Error(`Failed to list video questions for lesson "${lessonId}": ${describeError(error)}`);
  }
}

export async function getLessonVideoQuestionById(questionId: string): Promise<TLessonVideoQuestion | null> {
  try {
    const [row] = await db
      .select()
      .from(schema.lessonVideoQuestion)
      .where(eq(schema.lessonVideoQuestion.id, questionId))
      .limit(1);

    return row ?? null;
  } catch (error) {
    console.error('getLessonVideoQuestionById error:', error);
    throw new Error(`Failed to get video question "${questionId}": ${describeError(error)}`);
  }
}

/**
 * Makes the questions of one lesson video match `drafts`: drafts whose id already belongs to that video are
 * updated in place (keeping learner responses), the rest are inserted with fresh ids, and missing rows are deleted.
 */
export async function replaceLessonVideoQuestionsForAsset(
  lessonId: string,
  assetId: string,
  drafts: LessonVideoQuestionDraft[]
): Promise<TLessonVideoQuestion[]> {
  try {
    return await db.transaction(async (tx) => {
      const existing = await listLessonVideoQuestionsForAsset(lessonId, assetId, tx);
      const existingIds = new Set(existing.map((question) => question.id));
      const keptDrafts = drafts.filter((draft) => draft.id && existingIds.has(draft.id));
      const newDrafts = drafts.filter((draft) => !draft.id || !existingIds.has(draft.id));
      const keptIds = keptDrafts.map((draft) => draft.id as string);
      const assetScope = and(
        eq(schema.lessonVideoQuestion.lessonId, lessonId),
        eq(schema.lessonVideoQuestion.assetId, assetId)
      );

      await tx
        .delete(schema.lessonVideoQuestion)
        .where(keptIds.length > 0 ? and(assetScope, notInArray(schema.lessonVideoQuestion.id, keptIds)) : assetScope);

      const now = new Date().toISOString();
      for (const draft of keptDrafts) {
        await tx
          .update(schema.lessonVideoQuestion)
          .set({
            atSeconds: draft.atSeconds,
            prompt: draft.prompt,
            options: draft.options,
            explanation: draft.explanation,
            updatedAt: now
          })
          .where(eq(schema.lessonVideoQuestion.id, draft.id as string));
      }

      if (newDrafts.length > 0) {
        await tx.insert(schema.lessonVideoQuestion).values(
          newDrafts.map((draft) => ({
            lessonId,
            assetId,
            atSeconds: draft.atSeconds,
            prompt: draft.prompt,
            options: draft.options,
            explanation: draft.explanation
          }))
        );
      }

      return listLessonVideoQuestionsForAsset(lessonId, assetId, tx);
    });
  } catch (error) {
    console.error('replaceLessonVideoQuestionsForAsset error:', error);
    throw new Error(`Failed to save video questions for lesson "${lessonId}": ${describeError(error)}`);
  }
}

export async function createLessonVideoQuestions(
  values: TNewLessonVideoQuestion[],
  dbClient: DbOrTxClient = db
): Promise<TLessonVideoQuestion[]> {
  if (values.length === 0) return [];

  try {
    return await dbClient.insert(schema.lessonVideoQuestion).values(values).returning();
  } catch (error) {
    console.error('createLessonVideoQuestions error:', error);
    throw new Error(`Failed to create video questions: ${describeError(error)}`);
  }
}

export async function deleteLessonVideoQuestionsByLessonId(lessonId: string, dbClient: DbOrTxClient = db) {
  try {
    await dbClient.delete(schema.lessonVideoQuestion).where(eq(schema.lessonVideoQuestion.lessonId, lessonId));
  } catch (error) {
    console.error('deleteLessonVideoQuestionsByLessonId error:', error);
    throw new Error(`Failed to delete video questions for lesson "${lessonId}": ${describeError(error)}`);
  }
}

export async function listLessonVideoQuestionResponses(
  profileId: string,
  questionIds: string[]
): Promise<TLessonVideoQuestionResponse[]> {
  if (questionIds.length === 0) return [];

  try {
    return await db
      .select()
      .from(schema.lessonVideoQuestionResponse)
      .where(
        and(
          eq(schema.lessonVideoQuestionResponse.profileId, profileId),
          inArray(schema.lessonVideoQuestionResponse.questionId, questionIds)
        )
      );
  } catch (error) {
    console.error('listLessonVideoQuestionResponses error:', error);
    throw new Error(`Failed to list video question responses: ${describeError(error)}`);
  }
}

/**
 * Counts one answer attempt; the first correct attempt stamps `passedAt`, which later attempts never clear.
 */
export async function recordLessonVideoQuestionAttempt(
  questionId: string,
  profileId: string,
  passed: boolean
): Promise<TLessonVideoQuestionResponse> {
  try {
    const now = new Date().toISOString();
    const passedAt = passed ? now : null;
    const [row] = await db
      .insert(schema.lessonVideoQuestionResponse)
      .values({ questionId, profileId, attempts: 1, passedAt, updatedAt: now })
      .onConflictDoUpdate({
        target: [schema.lessonVideoQuestionResponse.questionId, schema.lessonVideoQuestionResponse.profileId],
        set: {
          attempts: sql`${schema.lessonVideoQuestionResponse.attempts} + 1`,
          passedAt: sql`coalesce(${schema.lessonVideoQuestionResponse.passedAt}, excluded.passed_at)`,
          updatedAt: now
        }
      })
      .returning();

    if (!row) {
      throw new Error('No response row returned');
    }

    return row;
  } catch (error) {
    console.error('recordLessonVideoQuestionAttempt error:', error);
    throw new Error(`Failed to record video question attempt for "${questionId}": ${describeError(error)}`);
  }
}
