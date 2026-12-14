import type { TJobApplicationStatus, TJobPostingStatus } from '../validation/job-postings';

export const JOB_POSTING_TIME_ZONE = 'Asia/Ho_Chi_Minh';

/** Where a posting stands for applicants: EXPIRED is an OPEN posting whose closing date has passed. */
export type JobPostingPhase = 'DRAFT' | 'OPEN' | 'EXPIRED' | 'CLOSED';

/** The calendar date (YYYY-MM-DD) of `now` in the business time zone, the day closing dates are compared against. */
export function jobPostingToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: JOB_POSTING_TIME_ZONE }).format(now);
}

/** A posting stays open through its closing date and expires the day after. */
export function jobPostingPhase(posting: { status: string; closesAt: string | null }, today: string): JobPostingPhase {
  const status = posting.status as TJobPostingStatus;
  if (status !== 'OPEN') return status;

  return posting.closesAt !== null && posting.closesAt < today ? 'EXPIRED' : 'OPEN';
}

/** Whether a person whose application to the posting has `applicationStatus` (null when none) may apply now. */
export function canApplyToJobPosting(phase: JobPostingPhase, applicationStatus: TJobApplicationStatus | null): boolean {
  return phase === 'OPEN' && (applicationStatus === null || applicationStatus === 'WITHDRAWN');
}

/** Whether an applicant may still withdraw an application in `status`. */
export function canWithdrawJobApplication(status: TJobApplicationStatus): boolean {
  return status === 'SUBMITTED' || status === 'REVIEWING';
}
