/** How many questions one day's quick review asks. */
export const OFFICE_REVIEW_SIZE = 3;

/** Question types a quick review can check by itself: single answer, multiple answers and true/false. */
export const OFFICE_REVIEW_QUESTION_TYPES = [1, 2, 4] as const;

/**
 * Days until a card comes back, by its box. A right answer moves the card one box up, so the same question returns
 * later and later; a wrong answer sends it back to the first box, to be asked again tomorrow.
 */
export const OFFICE_REVIEW_INTERVAL_DAYS = [1, 2, 4, 7, 14, 30] as const;

const DAY_MS = 86_400_000;

export interface OfficeReviewCard {
  box: number;
  correctCount: number;
  wrongCount: number;
}

/** The calendar day `days` after `day`, both as `YYYY-MM-DD`. */
export function officeAddDays(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Where a card goes after an answer on `today`: its new box and the day it is due again. */
export function officeReviewNextCard(
  card: OfficeReviewCard | null,
  isCorrect: boolean,
  today: string
): OfficeReviewCard & { dueDay: string } {
  const lastBox = OFFICE_REVIEW_INTERVAL_DAYS.length - 1;
  const box = isCorrect ? Math.min((card ? card.box : -1) + 1, lastBox) : 0;

  return {
    box,
    correctCount: (card?.correctCount ?? 0) + (isCorrect ? 1 : 0),
    wrongCount: (card?.wrongCount ?? 0) + (isCorrect ? 0 : 1),
    dueDay: officeAddDays(today, OFFICE_REVIEW_INTERVAL_DAYS[box])
  };
}

/** Whether the chosen options are exactly the correct ones, in any order. */
export function officeReviewIsCorrect(
  correctOptionIds: readonly number[],
  chosenOptionIds: readonly number[]
): boolean {
  const correct = new Set(correctOptionIds);
  const chosen = new Set(chosenOptionIds);

  return correct.size > 0 && correct.size === chosen.size && [...chosen].every((id) => correct.has(id));
}

/** A stable pseudo-random rank of a question for one day. */
function dailyRank(questionId: number, seed: number): number {
  let hash = Math.imul(questionId ^ Math.imul(seed, 0x9e3779b1), 0x85ebca6b);
  hash ^= hash >>> 13;
  hash = Math.imul(hash, 0xc2b2ae35);
  hash ^= hash >>> 16;

  return hash >>> 0;
}

/**
 * Picks the day's questions: cards that are due first, the longest overdue and the weakest first, then questions
 * never reviewed, in an order that changes every day but is the same all day long.
 */
export function officePickReviewQuestions(
  due: { questionId: number; dueDay: string; box: number }[],
  fresh: number[],
  today: string,
  size: number = OFFICE_REVIEW_SIZE
): number[] {
  const picked = [...due]
    .sort((a, b) => a.dueDay.localeCompare(b.dueDay) || a.box - b.box || a.questionId - b.questionId)
    .map((card) => card.questionId)
    .slice(0, size);
  const seed = Date.parse(`${today}T00:00:00Z`) / DAY_MS;
  const shuffled = [...fresh].sort((a, b) => dailyRank(a, seed) - dailyRank(b, seed) || a - b);
  for (const questionId of shuffled) {
    if (picked.length >= size) break;
    if (!picked.includes(questionId)) picked.push(questionId);
  }

  return picked;
}
