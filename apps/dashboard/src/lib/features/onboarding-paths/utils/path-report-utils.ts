import type { ExportDocument } from '@cio/utils/export';

import type { LearnerFilter, OnboardingPathLearnerState, OnboardingPathReportLearner } from './types';

type BadgeVariant = 'success' | 'info' | 'secondary';

export const LEARNER_STATE_VARIANT: Record<OnboardingPathLearnerState, BadgeVariant> = {
  COMPLETED: 'success',
  IN_PROGRESS: 'info',
  NOT_STARTED: 'secondary'
};

export const LEARNER_FILTERS: LearnerFilter[] = [
  'all',
  'overdue',
  'due_soon',
  'NOT_STARTED',
  'IN_PROGRESS',
  'COMPLETED'
];

/** Lowercase text without Vietnamese diacritics, for forgiving search. */
export function foldText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLocaleLowerCase('vi')
    .trim();
}

export function matchesLearnerFilter(learner: OnboardingPathReportLearner, filter: LearnerFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'overdue') return learner.isOverdue;
  if (filter === 'due_soon') return learner.isDueSoon;

  return learner.state === filter;
}

/** Learners passing `filter` whose name, code or department contains `search`. */
export function filterLearners<TLearner extends OnboardingPathReportLearner>(
  learners: TLearner[],
  filter: LearnerFilter,
  search: string
): TLearner[] {
  const needle = foldText(search);

  return learners.filter((learner) => {
    if (!matchesLearnerFilter(learner, filter)) return false;
    if (!needle) return true;

    const haystack = foldText(`${learner.fullname} ${learner.employeeCode} ${learner.department}`);

    return haystack.includes(needle);
  });
}

export function countLearners(learners: OnboardingPathReportLearner[], filter: LearnerFilter): number {
  return learners.filter((learner) => matchesLearnerFilter(learner, filter)).length;
}

/** Share of `part` in `whole` as a CSS width; 0% when `whole` is zero. */
export function shareWidth(part: number, whole: number): string {
  return `${whole > 0 ? (part / whole) * 100 : 0}%`;
}

/** Tailwind classes for a completion rate: red under 40%, amber under 70%, green otherwise. */
export function completionTone(rate: number | null): string {
  if (rate === null) return 'ui:text-muted-foreground';
  if (rate < 40) return 'ui:text-danger-foreground';
  if (rate < 70) return 'ui:text-warning-foreground';

  return 'ui:text-success-foreground';
}

export function completionBarTone(rate: number | null): string {
  if (rate === null) return 'bg-slate-300';
  if (rate < 40) return 'bg-rose-500';
  if (rate < 70) return 'bg-amber-500';

  return 'bg-emerald-500';
}

export function buildPathLearnersExport(
  learners: OnboardingPathReportLearner[],
  title: string,
  headers: Record<'employee' | 'code' | 'department' | 'stage' | 'progress' | 'due' | 'state' | 'overdue', string>,
  labels: {
    state: (state: OnboardingPathLearnerState) => string;
    stage: (learner: OnboardingPathReportLearner) => string;
    yes: string;
  }
): ExportDocument<OnboardingPathReportLearner> {
  return {
    filename: 'mp-learning-learning-path-report',
    title,
    columns: [
      { key: 'employee', header: headers.employee, value: (row) => row.fullname },
      { key: 'code', header: headers.code, value: (row) => row.employeeCode },
      { key: 'department', header: headers.department, value: (row) => row.department },
      { key: 'stage', header: headers.stage, value: (row) => labels.stage(row) },
      { key: 'progress', header: headers.progress, value: (row) => `${row.percent}%` },
      { key: 'due', header: headers.due, value: (row) => row.dueDate },
      { key: 'state', header: headers.state, value: (row) => labels.state(row.state) },
      { key: 'overdue', header: headers.overdue, value: (row) => (row.isOverdue ? labels.yes : '') }
    ],
    rows: learners
  };
}
