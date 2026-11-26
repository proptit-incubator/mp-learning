import { normalizeLearningSearch } from './learning-overview';
import type { TrainingRecordCategory, TrainingRecordFilters, TrainingRecordRow, TrainingRecordScope } from './types';

export const TRAINING_RECORD_CATEGORIES = [
  'all',
  'coursework',
  'certificate'
] as const satisfies TrainingRecordCategory[];

const statuses = [
  'completed',
  'waived',
  'expired',
  'issued',
  'revoked',
  'certificate_expired',
  'superseded',
  'reopened',
  'legacy'
] as const satisfies TrainingRecordRow['status'][];
const vietnamDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
});

function evidenceDate(value: string | null | undefined): string | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}(?:$|[T ])/.test(value)) return null;

  const calendarDate = value.slice(0, 10);
  const calendar = new Date(`${calendarDate}T00:00:00Z`);
  if (!Number.isFinite(calendar.getTime()) || calendar.toISOString().slice(0, 10) !== calendarDate) return null;

  if (value.length === 10) return calendar.toISOString();
  if (!/(?:Z|[+-]\d{2}(?::?\d{2})?)$/i.test(value)) return null;

  const timestamp = new Date(value.replace(' ', 'T').replace(/([+-]\d{2})$/, '$1:00'));
  return Number.isFinite(timestamp.getTime()) ? timestamp.toISOString() : null;
}

export function selectTrainingRecordScope(rows: readonly TrainingRecordRow[], scope: TrainingRecordScope) {
  return rows.filter((row) => (scope === 'current' ? row.history === null : row.history !== null));
}

export function trainingRecordCalendarDate(value: string | null): string {
  const date = evidenceDate(value);
  if (!date) return '';

  const parts = Object.fromEntries(vietnamDateFormatter.formatToParts(new Date(date)).map(({ type, value }) => [type, value]));
  return `${parts.year.padStart(4, '0')}-${parts.month}-${parts.day}`;
}

export function getTrainingRecordFilterOptions(rows: readonly TrainingRecordRow[]) {
  const years = rows.map((row) => trainingRecordCalendarDate(row.date).slice(0, 4)).filter(Boolean);
  return {
    statuses: statuses.filter((status) => rows.some((row) => row.status === status)),
    years: [...new Set(years)].sort((left, right) => right.localeCompare(left))
  };
}

export function filterTrainingRecord(
  rows: readonly TrainingRecordRow[],
  category: TrainingRecordCategory,
  { search = '', status = 'all', year = 'all' }: Partial<TrainingRecordFilters> = {}
) {
  const query = normalizeLearningSearch(search);
  return rows.filter((row) => {
    if (category !== 'all' && row.category !== category) return false;
    if (status !== 'all' && row.status !== status) return false;
    if (year !== 'all' && trainingRecordCalendarDate(row.date).slice(0, 4) !== year) return false;

    return normalizeLearningSearch(row.title).includes(query);
  });
}

function csvCell(value: string) {
  const safe = /^[\s\p{Cc}\p{Cf}]*[=+@\-\t\r\n\uFF1D\uFF0B\uFF0D\uFF20]/u.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function toTrainingRecordCsv(rows: readonly TrainingRecordRow[], translate: (key: string) => string): string {
  const header = ['category', 'title', 'status', 'date'].map((column) => translate(`training_record.csv.${column}`));
  const lines = rows.map((row) => [
    translate(`training_record.categories.${row.category}`),
    row.title,
    [translate(`training_record.status.${row.status}`), row.history && translate(`training_record.history.${row.history}`)]
      .filter(Boolean)
      .join(' — '),
    trainingRecordCalendarDate(row.date)
  ]);
  return '\ufeff' + [header, ...lines].map((line) => line.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
