export type LearnerPathStatus = 'completed' | 'renewing' | 'overdue' | 'dueSoon' | 'active';

type PathDeadline = {
  completed: boolean;
  requiredExpired: number;
  overdue: boolean;
  dueDate: string | null;
};

const DUE_SOON_MS = 14 * 86_400_000;
const priority: Record<LearnerPathStatus, number> = { renewing: 0, overdue: 1, dueSoon: 2, active: 3, completed: 4 };

function deadline(value: string | null) {
  const timestamp = value ? Date.parse(value) : NaN;
  return Number.isFinite(timestamp) ? timestamp : Number.POSITIVE_INFINITY;
}

export function learnerPathStatus(path: PathDeadline, now: number): LearnerPathStatus {
  if (path.completed) return 'completed';
  if (path.requiredExpired > 0) return 'renewing';
  const due = deadline(path.dueDate);
  if (path.overdue || due < now) return 'overdue';
  return due <= now + DUE_SOON_MS ? 'dueSoon' : 'active';
}

export function rankLearnerPaths<T extends PathDeadline>(paths: readonly T[], now: number) {
  return paths
    .map((path) => ({ path, state: learnerPathStatus(path, now) }))
    .sort((a, b) => {
      const stateOrder = priority[a.state] - priority[b.state];
      if (stateOrder || a.state === 'completed') return stateOrder;
      const left = deadline(a.path.dueDate);
      const right = deadline(b.path.dueDate);
      return left === right ? 0 : left < right ? -1 : 1;
    });
}
