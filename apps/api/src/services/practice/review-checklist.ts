import {
  PRACTICE_REVIEW_CHECKLIST_LIMIT,
  ZPracticeReviewChecklistItem,
  type TPracticeReviewChecklistItem
} from '@cio/utils/validation/practice';
import { AppError, ErrorCodes } from '@api/utils/errors';

function normalizeCriterionLabel(label: string) {
  return label.normalize('NFC').trim().replace(/\s+/g, ' ');
}

export function draftReviewChecklist(evaluationCriteria: string): TPracticeReviewChecklistItem[] {
  const seen = new Set<string>();
  const items: TPracticeReviewChecklistItem[] = [];
  for (const line of evaluationCriteria.split(/\r\n|\n|\r/)) {
    const label = normalizeCriterionLabel(line);
    const key = label.toLowerCase();
    if (!label || seen.has(key)) continue;

    seen.add(key);
    items.push({ label, mark: null });
    if (items.length === PRACTICE_REVIEW_CHECKLIST_LIMIT) break;
  }

  return items;
}

function indexReviewChecklist(snapshot: TPracticeReviewChecklistItem[] | null) {
  const items = new Map<string, TPracticeReviewChecklistItem>();
  const parsed = ZPracticeReviewChecklistItem.array().max(PRACTICE_REVIEW_CHECKLIST_LIMIT).safeParse(snapshot);
  if (!parsed.success) return items;

  for (const item of parsed.data) {
    const key = normalizeCriterionLabel(item.label).toLowerCase();
    if (key && !items.has(key)) items.set(key, item);
  }

  return items;
}

export function compareReviewChecklists(
  original: TPracticeReviewChecklistItem[] | null,
  retake: TPracticeReviewChecklistItem[] | null
) {
  const before = indexReviewChecklist(original);
  const after = indexReviewChecklist(retake);
  const criteria = [];
  for (const [key, item] of before) {
    const match = after.get(key);
    if (!match) continue;

    criteria.push({ label: item.label, originalMark: item.mark, retakeMark: match.mark });
  }

  return { criteria, unmatchedCount: before.size + after.size - 2 * criteria.length };
}

export function validateReviewChecklist(
  canonical: TPracticeReviewChecklistItem[],
  submitted: TPracticeReviewChecklistItem[]
): TPracticeReviewChecklistItem[] {
  if (submitted.length !== canonical.length || canonical.some((item, index) => item.label !== submitted[index].label)) {
    throw new AppError('Review checklist criteria have changed', ErrorCodes.VALIDATION_ERROR, 400, 'checklist');
  }

  return canonical.map((item, index) => ({ label: item.label, mark: submitted[index].mark }));
}
