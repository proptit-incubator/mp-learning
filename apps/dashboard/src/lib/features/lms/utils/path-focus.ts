type PathFocusSource = {
  id: string;
  title: string;
  completed: boolean;
  dueDate: string | null;
  requiredSatisfied: number;
  requiredTotal: number;
  nextRequiredItemId: string | null;
  courses: readonly { id: string; courseId: string | null; title: string | null; state: string }[];
  readiness: { status: string; scenarioId: string | null; scenarioTitle: string | null } | null;
};

type FocusAction = {
  pathId: string;
  pathTitle: string;
  kind: 'course' | 'practice';
  title: string;
  itemId: string;
  dueDate: string | null;
  completed: number;
  total: number;
  state: string;
};

function deadline(date: string | null) {
  const timestamp = date ? Date.parse(date) : NaN;
  return Number.isFinite(timestamp) ? timestamp : Number.POSITIVE_INFINITY;
}

export function getPathFocus(
  paths: readonly PathFocusSource[],
  availableCourseIds: ReadonlySet<string>,
  now: number
): FocusAction | null {
  const candidates: FocusAction[] = [];
  for (const path of paths) {
    const common = {
      pathId: path.id,
      pathTitle: path.title,
      dueDate: path.dueDate,
      completed: path.requiredSatisfied,
      total: path.requiredTotal
    };
    const course = path.courses.find((item) => item.id === path.nextRequiredItemId);
    if (
      !path.completed &&
      course?.title &&
      course.courseId &&
      course.state !== 'locked' &&
      availableCourseIds.has(course.courseId)
    ) {
      candidates.push({ ...common, kind: 'course', itemId: course.courseId, title: course.title, state: course.state });
    } else if (
      path.completed &&
      path.readiness &&
      ['practice', 'retry'].includes(path.readiness.status) &&
      path.readiness.scenarioId &&
      path.readiness.scenarioTitle
    ) {
      candidates.push({
        ...common,
        kind: 'practice',
        itemId: path.readiness.scenarioId,
        title: path.readiness.scenarioTitle,
        state: path.readiness.status
      });
    }
  }
  const rank = (action: FocusAction) =>
    action.state === 'expired' ? 0 : deadline(action.dueDate) < now ? 1 : action.state === 'retry' ? 2 : 3;
  return (
    candidates.sort((a, b) => {
      const priority = rank(a) - rank(b);
      if (priority) return priority;
      const left = deadline(a.dueDate);
      const right = deadline(b.dueDate);
      return left === right ? 0 : left < right ? -1 : 1;
    })[0] ?? null
  );
}
