import { describe, expect, it } from 'vitest';
import {
  createVideoQuestionDraft,
  findDueVideoQuestion,
  getPreviousCheckpointSeconds,
  getVideoQuestionDraftErrors,
  parseVideoTimestamp
} from './video-question-utils';

const questions = [
  { id: 'late', atSeconds: 90, passed: false },
  { id: 'early', atSeconds: 30, passed: false },
  { id: 'done', atSeconds: 10, passed: true }
];

describe('findDueVideoQuestion', () => {
  it('returns nothing before the first unpassed checkpoint', () => {
    expect(findDueVideoQuestion(questions, 29.9)).toBeNull();
  });

  it('stops at the earliest skipped checkpoint after a forward seek', () => {
    expect(findDueVideoQuestion(questions, 120)?.id).toBe('early');
  });

  it('skips passed questions', () => {
    const remaining = questions.map((question) => (question.id === 'early' ? { ...question, passed: true } : question));

    expect(findDueVideoQuestion(remaining, 120)?.id).toBe('late');
  });
});

describe('getPreviousCheckpointSeconds', () => {
  it('returns the latest earlier checkpoint or 0', () => {
    expect(getPreviousCheckpointSeconds(questions, 90)).toBe(30);
    expect(getPreviousCheckpointSeconds(questions, 10)).toBe(0);
  });
});

describe('parseVideoTimestamp', () => {
  it('parses seconds, m:ss and h:mm:ss', () => {
    expect(parseVideoTimestamp('45')).toBe(45);
    expect(parseVideoTimestamp('2:05')).toBe(125);
    expect(parseVideoTimestamp(' 1:02:03 ')).toBe(3723);
  });

  it('rejects malformed text', () => {
    expect(parseVideoTimestamp('1:75')).toBeUndefined();
    expect(parseVideoTimestamp('abc')).toBeUndefined();
    expect(parseVideoTimestamp('')).toBeUndefined();
  });
});

describe('getVideoQuestionDraftErrors', () => {
  it('reports readable codes per draft', () => {
    const draft = createVideoQuestionDraft(200);
    const errors = getVideoQuestionDraftErrors([draft], 120).get(draft.key);

    expect(errors).toEqual(
      expect.arrayContaining(['prompt_required', 'option_label_required', 'correct_required', 'time_past_end'])
    );
  });

  it('accepts a complete draft', () => {
    const draft = createVideoQuestionDraft(10);
    draft.prompt = 'Question';
    draft.options = draft.options.map((option, index) => ({
      ...option,
      label: `Option ${index}`,
      isCorrect: index === 0
    }));

    expect(getVideoQuestionDraftErrors([draft], 120).size).toBe(0);
  });
});
