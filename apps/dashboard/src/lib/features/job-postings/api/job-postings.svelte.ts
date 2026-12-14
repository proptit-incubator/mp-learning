import { BaseApiWithErrors, classroomio } from '$lib/utils/services/api';
import {
  ZJobPostingCreate,
  type TJobApplicationReviewStatus,
  type TJobPostingStatus
} from '@cio/utils/validation/job-postings';
import { mapZodErrorsToTranslations } from '$lib/utils/validation';
import { snackbar } from '$features/ui/snackbar/store';
import type {
  ApplyToJobPostingRequest,
  CreateJobPostingRequest,
  DeleteJobPostingRequest,
  GetJobPostingRequest,
  JobPostingApplications,
  JobPostingDetail,
  JobPostingDraft,
  ListJobApplicationsRequest,
  ListManagedJobPostingsRequest,
  ListOpenJobPostingsRequest,
  ManagedJobPosting,
  OpenJobPosting,
  ReviewJobApplicationRequest,
  UpdateJobPostingRequest,
  WithdrawJobApplicationRequest
} from '../utils/types';

function errorCode(result: unknown): string | null {
  if (typeof result === 'object' && result !== null && 'code' in result) return String(result.code);

  return null;
}

const APPLY_ERROR_KEYS: Record<string, string> = {
  JOB_POSTING_NOT_OPEN: 'job_postings.errors.not_open',
  JOB_APPLICATION_EXISTS: 'job_postings.errors.already_applied'
};

class JobPostingsApi extends BaseApiWithErrors {
  openPostings = $state<OpenJobPosting[] | null>(null);
  managedPostings = $state<ManagedJobPosting[] | null>(null);
  isSaving = $state(false);

  async listOpen() {
    return this.execute<ListOpenJobPostingsRequest>({
      requestFn: () => classroomio['job-postings'].$get(),
      logContext: 'fetching open job postings',
      onSuccess: (response) => {
        this.openPostings = response.data;
      },
      onError: () => {
        this.openPostings = [];
        snackbar.error('job_postings.errors.load_failed');
      }
    });
  }

  async listManaged() {
    return this.execute<ListManagedJobPostingsRequest>({
      requestFn: () => classroomio['job-postings'].manage.$get({ query: {} }),
      logContext: 'fetching managed job postings',
      onSuccess: (response) => {
        this.managedPostings = response.data;
      },
      onError: () => {
        this.managedPostings = [];
        snackbar.error('job_postings.errors.load_failed');
      }
    });
  }

  /** Resolves null after reporting the failure, or when the posting is missing or still a draft. */
  async getPosting(postingId: string): Promise<JobPostingDetail | null> {
    const result = await this.execute<GetJobPostingRequest>({
      requestFn: () => classroomio['job-postings'][':postingId'].$get({ param: { postingId } }),
      logContext: 'fetching job posting',
      onError: (error) => {
        if (errorCode(error) !== 'JOB_POSTING_NOT_FOUND') snackbar.error('job_postings.errors.load_failed');
      }
    });

    return result?.data ?? null;
  }

  /** Creates or updates a posting. Resolves true when saved. */
  async savePosting(postingId: string | null, draft: JobPostingDraft): Promise<boolean> {
    const parsed = ZJobPostingCreate.safeParse(draft);
    if (!parsed.success) {
      this.errors = mapZodErrorsToTranslations(parsed.error);

      return false;
    }

    this.isSaving = true;
    const result = postingId
      ? await this.execute<UpdateJobPostingRequest>({
          requestFn: () => classroomio['job-postings'][':postingId'].$put({ param: { postingId }, json: parsed.data }),
          logContext: 'updating job posting',
          onError: () => snackbar.error('job_postings.errors.save_failed')
        })
      : await this.execute<CreateJobPostingRequest>({
          requestFn: () => classroomio['job-postings'].$post({ json: parsed.data }),
          logContext: 'creating job posting',
          onError: () => snackbar.error('job_postings.errors.save_failed')
        });
    this.isSaving = false;

    if (!result) return false;

    snackbar.success('job_postings.admin.saved');
    await this.listManaged();

    return true;
  }

  async setStatus(postingId: string, status: TJobPostingStatus) {
    const result = await this.execute<UpdateJobPostingRequest>({
      requestFn: () => classroomio['job-postings'][':postingId'].$put({ param: { postingId }, json: { status } }),
      logContext: 'changing job posting status',
      onError: () => snackbar.error('job_postings.errors.save_failed')
    });
    if (result) await this.listManaged();

    return Boolean(result);
  }

  async deletePosting(postingId: string): Promise<boolean> {
    this.isSaving = true;
    const result = await this.execute<DeleteJobPostingRequest>({
      requestFn: () => classroomio['job-postings'][':postingId'].$delete({ param: { postingId } }),
      logContext: 'deleting job posting',
      onError: () => snackbar.error('job_postings.errors.save_failed')
    });
    this.isSaving = false;
    if (!result) return false;

    snackbar.success('job_postings.admin.deleted');
    await this.listManaged();

    return true;
  }

  async listApplications(postingId: string): Promise<JobPostingApplications | null> {
    const result = await this.execute<ListJobApplicationsRequest>({
      requestFn: () => classroomio['job-postings'][':postingId'].applications.$get({ param: { postingId } }),
      logContext: 'fetching job applications',
      onError: (error) => {
        if (errorCode(error) !== 'JOB_POSTING_NOT_FOUND') snackbar.error('job_postings.errors.load_failed');
      }
    });

    return result?.data ?? null;
  }

  async reviewApplication(postingId: string, applicationId: string, status: TJobApplicationReviewStatus) {
    const result = await this.execute<ReviewJobApplicationRequest>({
      requestFn: () =>
        classroomio['job-postings'][':postingId'].applications[':applicationId'].$put({
          param: { postingId, applicationId },
          json: { status }
        }),
      logContext: 'reviewing job application',
      onError: () => snackbar.error('job_postings.errors.save_failed')
    });
    if (result) snackbar.success('job_postings.applications.updated');

    return Boolean(result);
  }

  /** Applies to a posting with an optional note. Resolves true when the application was sent. */
  async apply(postingId: string, note: string): Promise<boolean> {
    this.isSaving = true;
    const result = await this.execute<ApplyToJobPostingRequest>({
      requestFn: () => classroomio['job-postings'][':postingId'].apply.$post({ param: { postingId }, json: { note } }),
      logContext: 'applying to job posting',
      onError: (error) => snackbar.error(APPLY_ERROR_KEYS[errorCode(error) ?? ''] ?? 'job_postings.errors.apply_failed')
    });
    this.isSaving = false;
    if (!result) return false;

    snackbar.success('job_postings.detail.applied');

    return true;
  }

  async withdraw(postingId: string): Promise<boolean> {
    this.isSaving = true;
    const result = await this.execute<WithdrawJobApplicationRequest>({
      requestFn: () => classroomio['job-postings'][':postingId'].withdraw.$post({ param: { postingId } }),
      logContext: 'withdrawing job application',
      onError: () => snackbar.error('job_postings.errors.withdraw_failed')
    });
    this.isSaving = false;
    if (!result) return false;

    snackbar.success('job_postings.detail.withdrawn');

    return true;
  }
}

export const jobPostingsApi = new JobPostingsApi();
