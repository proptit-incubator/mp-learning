import type { ExportDocument } from '@cio/utils/export';
import type {
  LearningAssignmentRow,
  LearningCourseFilter,
  LearningDepartment,
  LearningReportCourse,
  LearningReportDay,
  LearningState
} from './types';

export function filterLearningReportCourses(
  courses: LearningReportCourse[],
  search: string,
  filter: LearningCourseFilter
) {
  const normalize = (value: string) =>
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/gi, 'd')
      .toLocaleLowerCase('vi')
      .trim();
  const normalizedSearch = normalize(search);
  return courses.filter((course) => {
    if (filter === 'overdue' && course.overdue === 0) return false;

    if (filter === 'assigned' && course.assigned === 0) return false;

    return normalize(course.title).includes(normalizedSearch);
  });
}

export function getLearningActivityScale(days: LearningReportDay[]) {
  return Math.max(1, ...days.map((day) => Math.max(day.lessons, day.submissions)));
}

export function buildLearningExport(
  courses: LearningReportCourse[],
  title: string,
  subtitle: string,
  headers: {
    course: string;
    assigned: string;
    notStarted: string;
    inProgress: string;
    completed: string;
    overdue: string;
    progress: string;
  }
): ExportDocument<LearningReportCourse> {
  return {
    filename: 'mp-learning-training-report',
    title,
    subtitle,
    columns: [
      { key: 'course', header: headers.course, value: (row) => row.title },
      { key: 'assigned', header: headers.assigned, value: (row) => row.assigned },
      { key: 'notStarted', header: headers.notStarted, value: (row) => row.not_started },
      { key: 'inProgress', header: headers.inProgress, value: (row) => row.in_progress },
      { key: 'completed', header: headers.completed, value: (row) => row.completed },
      { key: 'overdue', header: headers.overdue, value: (row) => row.overdue },
      { key: 'progress', header: headers.progress, value: (row) => (row.progress === null ? null : `${row.progress}%`) }
    ],
    rows: courses
  };
}

/** Share of a department's assignments that are completed, or null when nothing is assigned there. */
export function departmentCompletionRate(department: Pick<LearningDepartment, 'assigned' | 'completed'>) {
  return department.assigned > 0 ? Math.round((department.completed / department.assigned) * 100) : null;
}

export function buildAssignmentExport(
  rows: LearningAssignmentRow[],
  title: string,
  headers: Record<
    'employee' | 'code' | 'department' | 'course' | 'batch' | 'due' | 'state' | 'progress' | 'completed' | 'validUntil',
    string
  >,
  stateLabel: (state: LearningState) => string
): ExportDocument<LearningAssignmentRow> {
  const day = (value: string | null) => (value ? value.slice(0, 10) : null);
  return {
    filename: 'mp-learning-assigned-training',
    title,
    subtitle: '',
    columns: [
      { key: 'employee', header: headers.employee, value: (row) => row.fullname },
      { key: 'code', header: headers.code, value: (row) => row.employeeCode },
      { key: 'department', header: headers.department, value: (row) => row.department },
      { key: 'course', header: headers.course, value: (row) => row.courseTitle },
      { key: 'batch', header: headers.batch, value: (row) => row.batchLabel },
      { key: 'due', header: headers.due, value: (row) => day(row.dueDate) },
      { key: 'state', header: headers.state, value: (row) => stateLabel(row.state) },
      { key: 'progress', header: headers.progress, value: (row) => `${row.progress}%` },
      { key: 'completed', header: headers.completed, value: (row) => day(row.completedAt) },
      { key: 'validUntil', header: headers.validUntil, value: (row) => day(row.validUntil) }
    ],
    rows
  };
}

/** Completed share of a course's assignments that still have to be done, or null when none do. */
export function courseCompletionRate(course: Pick<LearningReportCourse, 'assigned' | 'completed' | 'waived'>) {
  const toComplete = course.assigned - course.waived;

  return toComplete > 0 ? Math.round((course.completed / toComplete) * 100) : null;
}

/** Text color for a completion rate: red under 40%, amber under 70%, green from 70%. */
export function rateTone(rate: number | null): string {
  if (rate === null) return 'ui:text-muted-foreground';
  if (rate < 40) return 'ui:text-danger-foreground';
  if (rate < 70) return 'ui:text-warning-foreground';

  return 'ui:text-success-foreground';
}

/** Background for a completion cell in a heatmap, from red through amber to green. */
export function rateCell(rate: number | null): string {
  if (rate === null) return 'ui:bg-muted ui:text-muted-foreground';
  if (rate < 25) return 'bg-rose-500/80 text-white';
  if (rate < 50) return 'bg-rose-300/70 text-rose-950';
  if (rate < 75) return 'bg-amber-300/70 text-amber-950';

  return 'bg-emerald-500/80 text-white';
}

/** Up to `limit` assigned courses most in need of attention: most overdue first, then lowest completion rate. */
export function coursesNeedingAttention(courses: LearningReportCourse[], limit = 5) {
  return courses
    .map((course) => ({ course, rate: courseCompletionRate(course) }))
    .filter((entry): entry is { course: LearningReportCourse; rate: number } => entry.rate !== null)
    .sort((left, right) => right.course.overdue - left.course.overdue || left.rate - right.rate)
    .slice(0, limit);
}
