import { describe, expect, it } from 'vitest';
import {
  OFFICE_REVIEW_INTERVAL_DAYS,
  officeAddDays,
  officePickReviewQuestions,
  officeReviewIsCorrect,
  officeReviewNextCard
} from '../src/functions/office-review';

describe('quick review schedule', () => {
  it('asks a new question again tomorrow after a right answer, and later each time', () => {
    const first = officeReviewNextCard(null, true, '2026-03-02');
    const second = officeReviewNextCard(first, true, first.dueDay);
    const third = officeReviewNextCard(second, true, second.dueDay);

    expect(first).toMatchObject({ box: 0, dueDay: '2026-03-03', correctCount: 1 });
    expect(second).toMatchObject({ box: 1, dueDay: '2026-03-05' });
    expect(third).toMatchObject({ box: 2, dueDay: '2026-03-09' });
  });

  it('sends a card back to the first box after a wrong answer', () => {
    const card = { box: 4, correctCount: 5, wrongCount: 0 };

    expect(officeReviewNextCard(card, false, '2026-03-02')).toEqual({
      box: 0,
      correctCount: 5,
      wrongCount: 1,
      dueDay: '2026-03-03'
    });
  });

  it('stops growing the interval at the last box', () => {
    const last = OFFICE_REVIEW_INTERVAL_DAYS.length - 1;
    const card = officeReviewNextCard({ box: last, correctCount: 9, wrongCount: 0 }, true, '2026-01-01');

    expect(card.box).toBe(last);
    expect(card.dueDay).toBe(officeAddDays('2026-01-01', OFFICE_REVIEW_INTERVAL_DAYS[last]));
  });

  it('adds days across month and year ends', () => {
    expect(officeAddDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(officeAddDays('2026-02-27', 2)).toBe('2026-03-01');
  });
});

describe('quick review answers', () => {
  it('needs exactly the correct options', () => {
    expect(officeReviewIsCorrect([3], [3])).toBe(true);
    expect(officeReviewIsCorrect([3, 5], [5, 3])).toBe(true);
    expect(officeReviewIsCorrect([3, 5], [3])).toBe(false);
    expect(officeReviewIsCorrect([3], [3, 4])).toBe(false);
    expect(officeReviewIsCorrect([], [])).toBe(false);
  });
});

describe('quick review picks', () => {
  it('asks due cards first, the most overdue and weakest first, then fills with new questions', () => {
    const due = [
      { questionId: 7, dueDay: '2026-03-02', box: 2 },
      { questionId: 8, dueDay: '2026-03-01', box: 3 },
      { questionId: 9, dueDay: '2026-03-02', box: 0 }
    ];

    expect(officePickReviewQuestions(due, [1, 2], '2026-03-02')).toEqual([8, 9, 7]);
    expect(officePickReviewQuestions(due.slice(0, 1), [1, 2, 3], '2026-03-02')).toHaveLength(3);
  });

  it('keeps the same picks all day and varies them between days', () => {
    const fresh = Array.from({ length: 40 }, (_, index) => index + 1);
    const today = officePickReviewQuestions([], fresh, '2026-03-02');

    expect(officePickReviewQuestions([], fresh, '2026-03-02')).toEqual(today);
    expect(officePickReviewQuestions([], fresh, '2026-03-03')).not.toEqual(today);
    expect(new Set(today).size).toBe(3);
  });

  it('returns fewer questions when there are not enough', () => {
    expect(officePickReviewQuestions([], [4], '2026-03-02')).toEqual([4]);
    expect(officePickReviewQuestions([], [], '2026-03-02')).toEqual([]);
  });
});
