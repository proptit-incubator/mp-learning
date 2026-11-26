import { DEFAULT_SESSION_DURATION_MINUTES } from '@cio/utils/functions/live-session';
import { getStudentCourseContinuePath } from '../../course/utils/student-course-navigation';
import type { MyPracticeAssignments } from '../../practice/utils/types';
import type { AgendaGroup, AgendaItem, AgendaSession, MyLearningPaths } from './types';

type Path = MyLearningPaths[number];
type AgendaPathSource = Pick<Path, 'id' | 'title' | 'dueDate' | 'completed' | 'nextRequiredItemId'> & {
  courses: readonly Pick<Path['courses'][number], 'id' | 'courseId' | 'title' | 'required' | 'state'>[];
};
type AgendaPracticeSource = Pick<MyPracticeAssignments[number], 'scenarioId' | 'scenarioTitle' | 'dueDate'>;

export const AGENDA_PRACTICE_LIMIT = 25;
export const AGENDA_GROUPS: readonly AgendaGroup[] = ['overdue', 'today', 'upcoming'];

const vietnamDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
});

export function getVietnamDate(date: Date): string {
  const parts = Object.fromEntries(vietnamDate.formatToParts(date).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function dateOnly(value: string | null): string | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;

  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value ? value : null;
}

function pathDate(value: string | null): string | null {
  if (!value) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return dateOnly(value);
  const timestamp = parseTimestamp(value);
  return timestamp ? getVietnamDate(timestamp) : null;
}

function parseTimestamp(value: string): Date | null {
  if (!/(?:Z|[+-]\d{2}(?::?\d{2})?)$/i.test(value)) return null;

  const timestamp = new Date(value.replace(' ', 'T').replace(/([+-]\d{2})$/, '$1:00'));
  return Number.isFinite(timestamp.getTime()) ? timestamp : null;
}

export function groupLearningAgenda(
  paths: readonly AgendaPathSource[],
  practice: readonly AgendaPracticeSource[],
  now: Date,
  sessions: readonly AgendaSession[] = []
): Record<AgendaGroup, AgendaItem[]> {
  const items: AgendaItem[] = [];
  const today = getVietnamDate(now);
  for (const path of paths) {
    const date = pathDate(path.dueDate);
    const target = path.courses.find((course) => course.id === path.nextRequiredItemId);
    if (
      path.completed ||
      !date ||
      !target?.required ||
      !target.courseId ||
      !target.title ||
      !['not_started', 'in_progress', 'expired'].includes(target.state)
    )
      continue;

    items.push({
      id: `path:${path.id}`,
      kind: 'path',
      title: path.title,
      targetTitle: target.title,
      date,
      href: getStudentCourseContinuePath(target.courseId)
    });
  }
  for (const assignment of practice) {
    const date = dateOnly(assignment.dueDate);
    if (!date || !assignment.scenarioId || !assignment.scenarioTitle) continue;

    items.push({
      id: `practice:${assignment.scenarioId}`,
      kind: 'practice',
      title: assignment.scenarioTitle,
      date,
      href: `/lms/practice/${assignment.scenarioId}`
    });
  }
  for (const session of sessions) {
    if (!session.lessonId || !session.lessonTitle || !session.courseId || !session.courseTitle) continue;
    if (!/^[\w-]+$/.test(session.courseId) || !/^[\w-]+$/.test(session.lessonId)) continue;

    if (!session.lessonAt || !dateOnly(session.lessonAt.slice(0, 10))) continue;

    const start = parseTimestamp(session.lessonAt);
    if (!start) continue;

    const duration = session.sessionDurationMinutes ?? DEFAULT_SESSION_DURATION_MINUTES;
    if (!Number.isFinite(duration) || duration <= 0 || start.getTime() + duration * 60_000 <= now.getTime()) continue;

    const startsAt = start.toISOString();
    const date = getVietnamDate(start);
    items.push({
      id: `session:${session.lessonId}`,
      kind: 'session',
      title: session.lessonTitle,
      targetTitle: session.courseTitle,
      date: date < today ? today : date,
      startsAt,
      sessionStatus: start.getTime() <= now.getTime() ? 'live' : session.response,
      href: `/courses/${session.courseId}/lessons/${session.lessonId}`
    });
  }

  items.sort((left, right) => {
    if (left.date !== right.date) return left.date < right.date ? -1 : 1;
    if (left.kind === 'session' && right.kind === 'session' && left.startsAt !== right.startsAt) {
      return left.startsAt < right.startsAt ? -1 : 1;
    }

    return left.id === right.id ? 0 : left.id < right.id ? -1 : 1;
  });

  const groups: Record<AgendaGroup, AgendaItem[]> = { overdue: [], today: [], upcoming: [] };
  for (const item of items) {
    const group = item.date < today ? 'overdue' : item.date === today ? 'today' : 'upcoming';
    groups[group].push(item);
  }
  return groups;
}
