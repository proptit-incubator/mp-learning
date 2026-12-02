/** How many questions one day's quick review asks. */
export const OFFICE_REVIEW_SIZE = 3;

/** Question types a quick review can check by itself: single answer, multiple answers and true/false. */
export const OFFICE_REVIEW_QUESTION_TYPES = [1, 2, 4] as const;

/** How many questions AI writes for one lesson, and how many options each has. */
export const OFFICE_REVIEW_AI_QUESTIONS_PER_LESSON = 3;
export const OFFICE_REVIEW_AI_OPTIONS = 4;

/** Lessons with less text than this are not worth asking about; AI would have to make questions up. */
export const OFFICE_REVIEW_AI_MIN_CONTENT = 200;

/**
 * Days until a card comes back, by its box. A right answer moves the card one box up, so the same question returns
 * later and later; a wrong answer sends it back to the first box, to be asked again tomorrow.
 */
export const OFFICE_REVIEW_INTERVAL_DAYS = [1, 2, 4, 7, 14, 30] as const;

const DAY_MS = 86_400_000;

/**
 * Where a review question comes from. `q:<id>` is a question of an exercise the person has done; `ai:<set>:<n>` is
 * question `n` that AI wrote for a lesson the person has completed.
 */
export type OfficeReviewItemRef =
  | { kind: 'exercise'; questionId: number }
  | { kind: 'ai'; setId: string; index: number };

export function officeReviewExerciseKey(questionId: number): string {
  return `q:${questionId}`;
}

export function officeReviewAiKey(setId: string, index: number): string {
  return `ai:${setId}:${index}`;
}

/** What a review key points at, or null for a key this version does not know. */
export function parseOfficeReviewKey(key: string): OfficeReviewItemRef | null {
  const exercise = /^q:(\d+)$/.exec(key);
  if (exercise) return { kind: 'exercise', questionId: Number(exercise[1]) };

  const ai = /^ai:([0-9a-f-]{36}):(\d+)$/.exec(key);
  if (ai) return { kind: 'ai', setId: ai[1], index: Number(ai[2]) };

  return null;
}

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

/** A stable pseudo-random rank of a review item for one day. */
function dailyRank(key: string, seed: number): number {
  let hash = Math.imul(seed, 0x9e3779b1) ^ 0x811c9dc5;
  for (let index = 0; index < key.length; index += 1) {
    hash = Math.imul(hash ^ key.charCodeAt(index), 0x01000193);
  }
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
  due: { key: string; dueDay: string; box: number }[],
  fresh: string[],
  today: string,
  size: number = OFFICE_REVIEW_SIZE
): string[] {
  const picked = [...due]
    .sort((a, b) => a.dueDay.localeCompare(b.dueDay) || a.box - b.box || a.key.localeCompare(b.key))
    .map((card) => card.key)
    .slice(0, size);
  const seed = Date.parse(`${today}T00:00:00Z`) / DAY_MS;
  const shuffled = [...fresh].sort((a, b) => dailyRank(a, seed) - dailyRank(b, seed) || a.localeCompare(b));
  for (const key of shuffled) {
    if (picked.length >= size) break;
    if (!picked.includes(key)) picked.push(key);
  }

  return picked;
}

/** Plain text of lesson content stored as HTML or Markdown, with whitespace collapsed and cut to `maxLength`. */
export function officeLessonPlainText(content: string, maxLength = 8000): string {
  return content
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[#*_`>]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}
