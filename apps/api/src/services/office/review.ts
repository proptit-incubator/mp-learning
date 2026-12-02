import {
  recordOfficeEventSafely,
  recordOfficeReviewCompleted,
  requestOfficeEventProcessing
} from '@cio/core/services/office/events';
import { db } from '@cio/db/drizzle';
import {
  getOfficeReviewCard,
  getOfficeReviewSession,
  insertOfficeReviewSession,
  listDueOfficeReviewCards,
  listNewOfficeReviewQuestionIds,
  listOfficeReviewQuestions,
  lockOfficeReviewSession,
  saveOfficeReviewCard,
  updateOfficeReviewSession
} from '@cio/db/queries/office';
import type { TOfficeReviewSession } from '@cio/db/types';
import {
  OFFICE_REVIEW_QUESTION_TYPES,
  OFFICE_REVIEW_SIZE,
  officePickReviewQuestions,
  officeReviewIsCorrect,
  officeReviewNextCard
} from '@cio/utils/functions/office-review';
import { OFFICE_DEFAULT_REWARD_RULES, officeBusinessDay, officeCoinForXp } from '@cio/utils/functions/office-rewards';
import type { TOfficeReviewAnswer } from '@cio/utils/validation/office';

import { AppError, ErrorCodes } from '@api/utils/errors';

import { assertOfficeEnabled } from './settings';

/** How many unseen questions to draw from before picking today's; enough for variety, small enough to stay quick. */
const NEW_QUESTION_POOL = 60;

async function ensureSession(organizationId: string, profileId: string, businessDay: string) {
  const stored = await getOfficeReviewSession(organizationId, profileId, businessDay);
  if (stored) return stored;

  const [due, fresh] = await Promise.all([
    listDueOfficeReviewCards(organizationId, profileId, businessDay),
    listNewOfficeReviewQuestionIds(organizationId, profileId, OFFICE_REVIEW_QUESTION_TYPES, NEW_QUESTION_POOL)
  ]);
  const questionIds = officePickReviewQuestions(
    due.map((card) => ({ questionId: card.questionId, dueDay: card.dueDay, box: card.box })),
    fresh,
    businessDay
  );
  if (!questionIds.length) return null;

  return insertOfficeReviewSession({ organizationId, profileId, businessDay, questionIds });
}

async function toView(session: TOfficeReviewSession | null, businessDay: string) {
  const reward = OFFICE_DEFAULT_REWARD_RULES.xp.REVIEW_COMPLETED;
  const base = {
    businessDay,
    size: OFFICE_REVIEW_SIZE,
    reward: { xp: reward, coin: officeCoinForXp(reward, OFFICE_DEFAULT_REWARD_RULES.coinRate) }
  };
  if (!session) return { ...base, isCompleted: false, items: [] };

  const questions = await listOfficeReviewQuestions(session.questionIds);

  return {
    ...base,
    isCompleted: Boolean(session.completedAt),
    items: questions.map((question) => {
      const answer = session.answers[String(question.id)] ?? null;

      return {
        questionId: question.id,
        title: question.title,
        isMultiple: question.typeId === 2,
        source: question.courseTitle,
        options: question.options.map((option) => ({ id: option.id, label: option.label })),
        answer: answer
          ? {
              optionIds: answer.optionIds,
              isCorrect: answer.isCorrect,
              correctOptionIds: question.options.filter((option) => option.isCorrect).map((option) => option.id)
            }
          : null
      };
    })
  };
}

/**
 * Today's quick review: up to three questions from exercises the person has done, due cards first. The day's
 * questions are fixed the first time they are asked for. Correct answers are only sent for questions already answered.
 */
export async function getOfficeReview(organizationId: string, profileId: string) {
  await assertOfficeEnabled(organizationId);

  const businessDay = officeBusinessDay(new Date());
  const session = await ensureSession(organizationId, profileId, businessDay);

  return toView(session, businessDay);
}

/**
 * Checks one answer of today's review, once per question, and moves the question's card up or back. Answering the
 * last question finishes the review and records it for its reward.
 */
export async function answerOfficeReview(organizationId: string, profileId: string, input: TOfficeReviewAnswer) {
  await assertOfficeEnabled(organizationId);

  const businessDay = officeBusinessDay(new Date());
  const isFinished = await db.transaction(async (transaction) => {
    const session = await lockOfficeReviewSession(organizationId, profileId, businessDay, transaction);
    if (!session || !session.questionIds.includes(input.questionId)) {
      throw new AppError('This question is not in today’s review', ErrorCodes.NOT_FOUND, 404);
    }
    if (session.answers[String(input.questionId)]) {
      throw new AppError('This question is already answered', ErrorCodes.CONFLICT, 409);
    }

    const [question] = await listOfficeReviewQuestions([input.questionId], transaction);
    if (!question) throw new AppError('Question not found', ErrorCodes.NOT_FOUND, 404);

    const correctIds = question.options.filter((option) => option.isCorrect).map((option) => option.id);
    const isCorrect = officeReviewIsCorrect(correctIds, input.optionIds);
    const answers = { ...session.answers, [String(input.questionId)]: { optionIds: input.optionIds, isCorrect } };
    const isComplete = session.questionIds.every((questionId) => answers[String(questionId)]);

    const card = await getOfficeReviewCard(organizationId, profileId, input.questionId, transaction);
    const next = officeReviewNextCard(card, isCorrect, businessDay);
    await saveOfficeReviewCard({ organizationId, profileId, questionId: input.questionId, ...next }, transaction);
    await updateOfficeReviewSession(
      session.id,
      { answers, completedAt: isComplete ? new Date().toISOString() : null },
      transaction
    );
    if (isComplete) {
      await recordOfficeEventSafely(transaction, (savepoint) =>
        recordOfficeReviewCompleted({ organizationId, profileId, businessDay }, savepoint)
      );
    }

    return isComplete;
  });

  if (isFinished) void requestOfficeEventProcessing();

  return toView(await getOfficeReviewSession(organizationId, profileId, businessDay), businessDay);
}
