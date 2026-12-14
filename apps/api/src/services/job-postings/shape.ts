import { jobPostingPhase } from '@cio/utils/functions/job-posting';
import type { TJobEmploymentType, TJobPostingStatus } from '@cio/utils/validation/job-postings';

/** A posting row with its enum columns typed and its phase on `today`. */
export function withPhase<TPosting extends { status: string; employmentType: string; closesAt: string | null }>(
  posting: TPosting,
  today: string
) {
  return {
    ...posting,
    status: posting.status as TJobPostingStatus,
    employmentType: posting.employmentType as TJobEmploymentType,
    phase: jobPostingPhase(posting, today)
  };
}
