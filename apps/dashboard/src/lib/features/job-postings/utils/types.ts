import { classroomio, type InferResponseType } from '$lib/utils/services/api';
import type { TJobEmploymentType, TJobPostingStatus } from '@cio/utils/validation/job-postings';

export type ListOpenJobPostingsRequest = (typeof classroomio)['job-postings']['$get'];
export type ListManagedJobPostingsRequest = (typeof classroomio)['job-postings']['manage']['$get'];
export type CreateJobPostingRequest = (typeof classroomio)['job-postings']['$post'];
export type GetJobPostingRequest = (typeof classroomio)['job-postings'][':postingId']['$get'];
export type UpdateJobPostingRequest = (typeof classroomio)['job-postings'][':postingId']['$put'];
export type DeleteJobPostingRequest = (typeof classroomio)['job-postings'][':postingId']['$delete'];
export type ApplyToJobPostingRequest = (typeof classroomio)['job-postings'][':postingId']['apply']['$post'];
export type WithdrawJobApplicationRequest = (typeof classroomio)['job-postings'][':postingId']['withdraw']['$post'];
export type ListJobApplicationsRequest = (typeof classroomio)['job-postings'][':postingId']['applications']['$get'];
export type ReviewJobApplicationRequest =
  (typeof classroomio)['job-postings'][':postingId']['applications'][':applicationId']['$put'];

type SuccessData<TRequest> = Extract<InferResponseType<TRequest>, { success: true }>['data'];

export type OpenJobPosting = SuccessData<ListOpenJobPostingsRequest>[number];
export type ManagedJobPosting = SuccessData<ListManagedJobPostingsRequest>[number];
export type JobPostingDetail = SuccessData<GetJobPostingRequest>;
export type JobPostingSkill = JobPostingDetail['skills'][number];
export type JobPostingApplications = SuccessData<ListJobApplicationsRequest>;
export type JobApplicationRow = JobPostingApplications['applications'][number];

export interface JobPostingDraft {
  jobRoleId: string;
  title: string;
  description: string;
  department: string;
  location: string;
  employmentType: TJobEmploymentType;
  openings: number;
  closesAt: string | null;
  status: TJobPostingStatus;
}
