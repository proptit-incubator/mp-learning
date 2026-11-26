import { eq } from 'drizzle-orm';
import { db, type DbOrTxClient } from '@db/drizzle';
import { courseTrainingFeedback } from '@db/schema';
import type { TCourseTrainingFeedback } from '@cio/utils/validation/course';

export async function readCourseTrainingFeedback(completionId: string, client: DbOrTxClient = db) {
  const [rating] = await client
    .select({ usefulness: courseTrainingFeedback.usefulness, confidence: courseTrainingFeedback.confidence })
    .from(courseTrainingFeedback)
    .where(eq(courseTrainingFeedback.completionId, completionId));
  return rating ?? null;
}

export async function writeCourseTrainingFeedback(
  completionId: string,
  rating: TCourseTrainingFeedback,
  client: DbOrTxClient = db
) {
  const [saved] = await client
    .insert(courseTrainingFeedback)
    .values({ completionId, ...rating })
    .onConflictDoUpdate({ target: courseTrainingFeedback.completionId, set: rating })
    .returning({ usefulness: courseTrainingFeedback.usefulness, confidence: courseTrainingFeedback.confidence });
  return saved ?? null;
}
