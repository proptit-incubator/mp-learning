import {
  recordOfficeEventSafely,
  recordOfficeReviewCompleted,
  requestOfficeEventProcessing
} from '@cio/core/services/office/events';
import { db, type DbOrTxClient } from '@cio/db/drizzle';
import {
  getOfficeReviewCard,
  getOfficeReviewSession,
  insertOfficeReviewSession,
  listDueOfficeReviewCards,
  listNewOfficeAiReviewKeys,
  listNewOfficeReviewQuestionKeys,
  listOfficeReviewAiSets,
  listOfficeReviewExerciseQuestions,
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
  officeReviewNextCard,
  parseOfficeReviewKey
} from '@cio/utils/functions/office-review';
import { OFFICE_DEFAULT_REWARD_RULES, officeBusinessDay, officeCoinForXp } from '@cio/utils/functions/office-rewards';
import type { TOfficeReviewAnswer } from '@cio/utils/validation/office';

import { AppError, ErrorCodes } from '@api/utils/errors';

import { writeOfficeReviewAiQuestions } from './review-ai';
import { assertOfficeEnabled } from './settings';

/** How many unseen questions to draw from before picking today's; enough for variety, small enough to stay quick. */
const NEW_QUESTION_POOL = 60;

/** One question as the review asks it, whether it comes from an exercise or was written by AI for a lesson. */
interface ReviewItem {
  key: string;
  questionId: number | null;
  title: string;
  isMultiple: boolean;
  source: string;
  isAiWritten: boolean;
  options: { id: number; label: string; isCorrect: boolean }[];
}

/** The questions behind `keys`, in the same order; keys whose question no longer exists are left out. */
async function loadItems(keys: string[], dbClient: DbOrTxClient = db): Promise<ReviewItem[]> {
  const refs = keys.map((key) => ({ key, ref: parseOfficeReviewKey(key) }));
  const questionIds = refs.flatMap(({ ref }) => (ref?.kind === 'exercise' ? [ref.questionId] : []));
  const setIds = [...new Set(refs.flatMap(({ ref }) => (ref?.kind === 'ai' ? [ref.setId] : [])))];
  const [questions, sets] = await Promise.all([
    listOfficeReviewExerciseQuestions(questionIds, dbClient),
    listOfficeReviewAiSets(setIds, dbClient)
  ]);

  return refs.flatMap(({ key, ref }): ReviewItem[] => {
    if (ref?.kind === 'exercise') {
      const question = questions.find((row) => row.id === ref.questionId);

      return question
        ? [
            {
              key,
              questionId: question.id,
              title: question.title,
              isMultiple: question.typeId === 2,
              source: question.courseTitle,
              isAiWritten: false,
              options: question.options.map(({ id, label, isCorrect }) => ({ id, label, isCorrect }))
            }
          ]
        : [];
    }

    if (ref?.kind === 'ai') {
      const set = sets.find((row) => row.id === ref.setId);
      const question = set?.questions[ref.index];

      return set && question
        ? [
            {
              key,
              questionId: null,
              title: question.question,
              isMultiple: false,
              source: set.lessonTitle,
              isAiWritten: true,
              options: question.options.map((label, index) => ({
                id: index + 1,
                label,
                isCorrect: index === question.correctIndex
              }))
            }
          ]
        : [];
    }

    return [];
  });
}

async function ensureSession(organizationId: string, profileId: string, businessDay: string) {
  const stored = await getOfficeReviewSession(organizationId, profileId, businessDay);
  if (stored) return stored;

  const [due, freshQuestions, freshAi] = await Promise.all([
    listDueOfficeReviewCards(organizationId, profileId, businessDay),
    listNewOfficeReviewQuestionKeys(organizationId, profileId, OFFICE_REVIEW_QUESTION_TYPES, NEW_QUESTION_POOL),
    listNewOfficeAiReviewKeys(organizationId, profileId, NEW_QUESTION_POOL)
  ]);
  if (freshQuestions.length + freshAi.length < OFFICE_REVIEW_SIZE * 2) {
    void writeOfficeReviewAiQuestions(organizationId, profileId);
  }

  const candidates = officePickReviewQuestions(
    due.map((card) => ({ key: card.itemKey, dueDay: card.dueDay, box: card.box })),
    [...freshQuestions, ...freshAi],
    businessDay,
    OFFICE_REVIEW_SIZE * 2
  );
  const items = await loadItems(candidates);
  const itemKeys = items.slice(0, OFFICE_REVIEW_SIZE).map((item) => item.key);
  if (!itemKeys.length) return null;

  return insertOfficeReviewSession({ organizationId, profileId, businessDay, itemKeys });
}

async function toView(session: TOfficeReviewSession | null, businessDay: string) {
  const reward = OFFICE_DEFAULT_REWARD_RULES.xp.REVIEW_COMPLETED;
  const base = {
    businessDay,
    size: OFFICE_REVIEW_SIZE,
    reward: { xp: reward, coin: officeCoinForXp(reward, OFFICE_DEFAULT_REWARD_RULES.coinRate) }
  };
  if (!session) return { ...base, isCompleted: false, items: [] };

  const items = await loadItems(session.itemKeys);

  return {
    ...base,
    isCompleted: Boolean(session.completedAt),
    items: items.map((item) => {
      const answer = session.answers[item.key] ?? null;

      return {
        key: item.key,
        title: item.title,
        isMultiple: item.isMultiple,
        source: item.source,
        isAiWritten: item.isAiWritten,
        options: item.options.map((option) => ({ id: option.id, label: option.label })),
        answer: answer
          ? {
              optionIds: answer.optionIds,
              isCorrect: answer.isCorrect,
              correctOptionIds: item.options.filter((option) => option.isCorrect).map((option) => option.id)
            }
          : null
      };
    })
  };
}

/**
 * Today's quick review: up to three questions, due ones first, from exercises the person has done and from
 * questions AI wrote for lessons they completed. The day's questions are fixed the first time they are asked for.
 * Correct answers are only sent for questions already answered.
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
    if (!session || !session.itemKeys.includes(input.itemKey)) {
      throw new AppError('This question is not in today’s review', ErrorCodes.NOT_FOUND, 404);
    }
    if (session.answers[input.itemKey]) {
      throw new AppError('This question is already answered', ErrorCodes.CONFLICT, 409);
    }

    const [item] = await loadItems([input.itemKey], transaction);
    if (!item) throw new AppError('Question not found', ErrorCodes.NOT_FOUND, 404);

    const correctIds = item.options.filter((option) => option.isCorrect).map((option) => option.id);
    const isCorrect = officeReviewIsCorrect(correctIds, input.optionIds);
    const answers = { ...session.answers, [input.itemKey]: { optionIds: input.optionIds, isCorrect } };
    const isComplete = session.itemKeys.every((key) => answers[key]);

    const card = await getOfficeReviewCard(organizationId, profileId, input.itemKey, transaction);
    const next = officeReviewNextCard(card, isCorrect, businessDay);
    await saveOfficeReviewCard(
      { organizationId, profileId, itemKey: input.itemKey, questionId: item.questionId, ...next },
      transaction
    );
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
