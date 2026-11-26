import { describe, expect, it } from 'vitest';
import { ZPracticeCallReview } from '@cio/utils/validation/practice';
import { draftReviewChecklist, validateReviewChecklist } from './review-checklist';

describe('human practice review checklist', () => {
  it('keeps the first eight distinct normalized nonempty lines in order', () => {
    const labels = [
      'Chào khách',
      'Xác nhận nhu cầu',
      ...Array.from({ length: 7 }, (_, index) => `Tiêu chí ${index + 1}`)
    ];
    const criteria = ['  ', '  Chào   khách  ', 'CHÀO KHÁCH', 'Xác nhận nhu cầu', ...labels.slice(2)].join('\r\n');
    expect(draftReviewChecklist(criteria)).toEqual(labels.slice(0, 8).map((label) => ({ label, mark: null })));
    expect(draftReviewChecklist(' \n\t\r\n')).toEqual([]);
  });

  it('only accepts marks on the exact canonical labels, including already archived criteria', () => {
    const original = draftReviewChecklist('Confirm need\nExplain options');
    const marked = [
      { ...original[0], mark: 'ACHIEVED' as const },
      { ...original[1], mark: 'NOT_OBSERVED' as const }
    ];
    const archived = validateReviewChecklist(original, marked);
    const edited = draftReviewChecklist('New criterion');
    expect(validateReviewChecklist(archived, marked)).toEqual(marked);
    expect(() => validateReviewChecklist(archived, edited)).toThrow('Review checklist criteria have changed');
    expect(() => validateReviewChecklist(archived, [marked[1], marked[0]])).toThrow();
    expect(() => validateReviewChecklist(archived, [marked[0]])).toThrow();
    expect(() => validateReviewChecklist(archived, [marked[0], marked[0]])).toThrow();
  });

  it('validates the four explicit choices while retaining omission for legacy clients', () => {
    const review = { score: null, comment: '', skillLevels: [] };
    expect(ZPracticeCallReview.parse(review)).not.toHaveProperty('checklist');
    const checklist = [
      { label: 'One', mark: 'ACHIEVED' },
      { label: 'Two', mark: 'NEEDS_COACHING' },
      { label: 'Three', mark: 'NOT_OBSERVED' },
      { label: 'Four', mark: null }
    ];
    expect(ZPracticeCallReview.parse({ ...review, checklist }).checklist).toEqual(checklist);
    expect(ZPracticeCallReview.safeParse({ ...review, checklist: [{ label: 'One', mark: 'AI' }] }).success).toBe(false);
    expect(ZPracticeCallReview.safeParse({ ...review, checklist: [] }).success).toBe(false);
    expect(
      ZPracticeCallReview.safeParse({ ...review, checklist: [...checklist, ...checklist, checklist[0]] }).success
    ).toBe(false);
  });
});
