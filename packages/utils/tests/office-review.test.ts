import { describe, expect, it } from 'vitest';
import {
  OFFICE_REVIEW_INTERVAL_DAYS,
  officeAddDays,
  officeLessonPlainText,
  officePickReviewQuestions,
  officeReviewAiKey,
  officeReviewExerciseKey,
  officeReviewIsCorrect,
  officeReviewNextCard,
  parseOfficeReviewKey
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
      { key: 'q:7', dueDay: '2026-03-02', box: 2 },
      { key: 'q:8', dueDay: '2026-03-01', box: 3 },
      { key: 'q:9', dueDay: '2026-03-02', box: 0 }
    ];

    expect(officePickReviewQuestions(due, ['q:1', 'q:2'], '2026-03-02')).toEqual(['q:8', 'q:9', 'q:7']);
    expect(officePickReviewQuestions(due.slice(0, 1), ['q:1', 'q:2', 'q:3'], '2026-03-02')).toHaveLength(3);
  });

  it('keeps the same picks all day and varies them between days', () => {
    const fresh = Array.from({ length: 40 }, (_, index) => `q:${index + 1}`);
    const today = officePickReviewQuestions([], fresh, '2026-03-02');

    expect(officePickReviewQuestions([], fresh, '2026-03-02')).toEqual(today);
    expect(officePickReviewQuestions([], fresh, '2026-03-03')).not.toEqual(today);
    expect(new Set(today).size).toBe(3);
  });

  it('returns fewer questions when there are not enough', () => {
    expect(officePickReviewQuestions([], ['q:4'], '2026-03-02')).toEqual(['q:4']);
    expect(officePickReviewQuestions([], [], '2026-03-02')).toEqual([]);
  });
});

describe('quick review keys', () => {
  it('round-trips exercise and AI question keys and rejects anything else', () => {
    const setId = '0f8fad5b-d9cb-469f-a165-70867728950e';

    expect(parseOfficeReviewKey(officeReviewExerciseKey(42))).toEqual({ kind: 'exercise', questionId: 42 });
    expect(parseOfficeReviewKey(officeReviewAiKey(setId, 2))).toEqual({ kind: 'ai', setId, index: 2 });
    expect(parseOfficeReviewKey('q:abc')).toBeNull();
    expect(parseOfficeReviewKey('ai:nope:1')).toBeNull();
  });
});

describe('lesson text for AI questions', () => {
  it('drops markup and collapses whitespace', () => {
    expect(officeLessonPlainText('<h2>Giá trị</h2><p>Khách&nbsp;hàng <b>luôn</b> đúng</p><script>x()</script>')).toBe(
      'Giá trị Khách hàng luôn đúng'
    );
    expect(officeLessonPlainText('## Tiêu đề\n\n**Đậm** và _nghiêng_')).toBe('Tiêu đề Đậm và nghiêng');
  });
});
