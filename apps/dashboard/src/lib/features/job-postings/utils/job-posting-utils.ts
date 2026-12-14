import { marked } from 'marked';
import { get } from 'svelte/store';
import { sanitizeHtml } from '@cio/ui/tools/sanitize';
import type { JobPostingPhase } from '@cio/utils/functions/job-posting';
import type { TJobApplicationStatus } from '@cio/utils/validation/job-postings';
import type { SkillReadiness } from '@cio/utils/functions/skill-readiness';

import { locale, supportedLocale } from '$lib/utils/functions/translations';

/** A posting description, written as Markdown or plain text, as sanitized HTML. */
export function renderPostingDescription(text: string): string {
  if (!text) return '';

  return sanitizeHtml(marked.parse(text, { async: false, gfm: true, breaks: true }) as string);
}

/** A `YYYY-MM-DD` closing date in the interface language, read as a calendar day with no time zone shift. */
export function formatClosingDate(closesAt: string): string {
  const [year, month, day] = closesAt.split('-').map(Number);
  const format = new Intl.DateTimeFormat(supportedLocale(get(locale)), { dateStyle: 'medium', timeZone: 'UTC' });

  return format.format(new Date(Date.UTC(year, month - 1, day)));
}

export type ReadinessTone = SkillReadiness | 'NONE';

export function readinessTone(readiness: SkillReadiness | null): ReadinessTone {
  return readiness ?? 'NONE';
}

export const READINESS_TONE_CLASS: Record<ReadinessTone, string> = {
  READY: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200',
  UNVERIFIED: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200',
  NOT_READY: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-200',
  NONE: 'ui:bg-muted ui:text-muted-foreground'
};

export const PHASE_TONE_CLASS: Record<JobPostingPhase, string> = {
  DRAFT: 'ui:bg-muted ui:text-muted-foreground',
  OPEN: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200',
  EXPIRED: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200',
  CLOSED: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-200'
};

export const APPLICATION_TONE_CLASS: Record<TJobApplicationStatus, string> = {
  SUBMITTED: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200',
  REVIEWING: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200',
  ACCEPTED: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200',
  REJECTED: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-200',
  WITHDRAWN: 'ui:bg-muted ui:text-muted-foreground'
};
