import type { TCourseQuickReference } from '@cio/utils/validation/course';

type StepText = { text: string; numbers: number[] };
type StepChange = {
  kind: 'changed' | 'added' | 'removed';
  before: StepText;
  after: StepText;
  count: number;
};
type FieldChange = { field: 'title' | 'context' | 'review-date'; before: string; after: string };

function stepNumbers(steps: string[], text: string) {
  return steps.flatMap((step, index) => (step === text ? [index + 1] : []));
}

function longestCommonSubsequenceLength(before: string[], after: string[]) {
  let previous = Array<number>(after.length + 1).fill(0);
  for (const step of before) {
    const current = [0];
    for (const [index, nextStep] of after.entries()) {
      current.push(step === nextStep ? previous[index] + 1 : Math.max(previous[index + 1], current[index]));
    }
    previous = current;
  }
  return previous[after.length];
}

export function getQuickReferenceChanges(
  published: TCourseQuickReference,
  draft: TCourseQuickReference,
  publishedReviewDate: string | null,
  draftReviewDate: string | null
) {
  const fields: FieldChange[] = [
    { field: 'title', before: published.title.trim(), after: draft.title.trim() },
    { field: 'context', before: published.context?.trim() ?? '', after: draft.context?.trim() ?? '' },
    { field: 'review-date', before: publishedReviewDate ?? '', after: draftReviewDate ?? '' }
  ];
  const changedFields = fields.filter(({ before, after }) => before !== after);
  const beforeSteps = published.steps.map((step) => step.trim());
  const afterSteps = draft.steps.map((step) => step.trim());
  const textGroups = [...new Set([...beforeSteps, ...afterSteps])].map((text) => ({
    text,
    before: stepNumbers(beforeSteps, text),
    after: stepNumbers(afterSteps, text)
  }));
  const sharedCount = textGroups.reduce((count, group) => count + Math.min(group.before.length, group.after.length), 0);
  const reordered =
    longestCommonSubsequenceLength(beforeSteps, afterSteps) < sharedCount
      ? textGroups.filter(({ before, after }) => before.length && after.length && before.join(',') !== after.join(','))
      : [];

  const steps: StepChange[] = [];
  const pairedTexts = new Set<string>();
  for (const [index, before] of beforeSteps.entries()) {
    const after = afterSteps[index];
    if (
      after === undefined ||
      afterSteps.includes(before) ||
      beforeSteps.includes(after) ||
      stepNumbers(beforeSteps, before).length !== 1 ||
      stepNumbers(afterSteps, after).length !== 1
    ) {
      continue;
    }

    steps.push({
      kind: 'changed',
      before: { text: before, numbers: [index + 1] },
      after: { text: after, numbers: [index + 1] },
      count: 1
    });
    pairedTexts.add(before);
    pairedTexts.add(after);
  }
  for (const { text, before, after } of textGroups) {
    if (pairedTexts.has(text) || before.length === after.length) continue;

    steps.push({
      kind: after.length > before.length ? 'added' : 'removed',
      before: { text: before.length ? text : '', numbers: before },
      after: { text: after.length ? text : '', numbers: after },
      count: Math.abs(after.length - before.length)
    });
  }

  if (!changedFields.length && !steps.length && !reordered.length) return null;

  return { fields: changedFields, steps, reordered };
}
