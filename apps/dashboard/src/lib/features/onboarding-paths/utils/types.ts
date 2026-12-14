import { classroomio, type InferResponseType } from '$lib/utils/services/api';
import type { TOnboardingPathStageKind, TOnboardingPathStatus } from '@cio/utils/validation/onboarding-path';

export type { OnboardingStageStatus } from '@cio/utils/functions/onboarding-path';

type OnboardingPathsClient = (typeof classroomio)['onboarding-paths'];

export type ListOnboardingPathsRequest = OnboardingPathsClient['$get'];
export type CreateOnboardingPathRequest = OnboardingPathsClient['$post'];
export type GetOnboardingPathRequest = OnboardingPathsClient[':pathId']['$get'];
export type UpdateOnboardingPathRequest = OnboardingPathsClient[':pathId']['$put'];
export type DeleteOnboardingPathRequest = OnboardingPathsClient[':pathId']['$delete'];
export type SaveOnboardingPathStructureRequest = OnboardingPathsClient[':pathId']['structure']['$put'];
export type ListOnboardingPathMembersRequest = OnboardingPathsClient[':pathId']['members']['$get'];
export type UpdateOnboardingPathMembersRequest = OnboardingPathsClient[':pathId']['members']['$put'];
export type ListMyOnboardingPathsRequest = OnboardingPathsClient['me']['$get'];
export type GetMyOnboardingPathRequest = OnboardingPathsClient['me'][':pathId']['$get'];
export type ExploreOnboardingPathsRequest = OnboardingPathsClient['explore']['$get'];
export type JoinOnboardingPathRequest = OnboardingPathsClient['me'][':pathId']['join']['$post'];
export type LeaveOnboardingPathRequest = OnboardingPathsClient['me'][':pathId']['$delete'];
export type GetOnboardingPathReportRequest = OnboardingPathsClient[':pathId']['report']['$get'];
export type GetOnboardingPathsAnalyticsRequest = OnboardingPathsClient['analytics']['$get'];
type ListOrganizationCoursesRequest = typeof classroomio.organization.courses.$get;

type SuccessData<TRequest> = Extract<InferResponseType<TRequest>, { success: true }>['data'];

export type OnboardingPathSummary = SuccessData<ListOnboardingPathsRequest>[number];
export type OnboardingPathDetail = SuccessData<GetOnboardingPathRequest>;
export type OnboardingPathStage = OnboardingPathDetail['stages'][number];
export type OnboardingPathItem = OnboardingPathStage['items'][number];
export type OnboardingPathMember = SuccessData<ListOnboardingPathMembersRequest>[number];
export type MyOnboardingPathSummary = SuccessData<ListMyOnboardingPathsRequest>[number];
export type MyOnboardingPath = SuccessData<GetMyOnboardingPathRequest>;
export type ExploredOnboardingPath = SuccessData<ExploreOnboardingPathsRequest>[number];
export type MyOnboardingPathStage = MyOnboardingPath['stages'][number];
export type MyOnboardingPathItem = MyOnboardingPathStage['items'][number];
export type OnboardingPathReport = SuccessData<GetOnboardingPathReportRequest>;
export type OnboardingPathReportLearner = OnboardingPathReport['learners'][number];
export type OnboardingPathReportItem = OnboardingPathReport['items'][number];
export type OnboardingPathReportStage = OnboardingPathReport['stages'][number];
export type OnboardingPathReportDepartment = OnboardingPathReport['departments'][number];
export type OnboardingPathLearnerState = OnboardingPathReportLearner['state'];
export type OnboardingPathsAnalytics = SuccessData<GetOnboardingPathsAnalyticsRequest>;
export type OnboardingPathAnalyticsRow = OnboardingPathsAnalytics['paths'][number];
export type OnboardingPathAnalyticsDepartment = OnboardingPathsAnalytics['departments'][number];
export type OnboardingPathAttentionRow = OnboardingPathsAnalytics['attention'][number];
export type LearnerFilter = 'all' | 'overdue' | 'due_soon' | 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED';
export type OnboardingPathCourseOption = SuccessData<ListOrganizationCoursesRequest>[number];

export type OnboardingPathStatus = TOnboardingPathStatus;
export type OnboardingPathStageKind = TOnboardingPathStageKind;

export interface OnboardingPathMetaDraft {
  title: string;
  description: string;
  jobRoleId: string | null;
  targetDays: number | null;
  status: OnboardingPathStatus;
  isOpen: boolean;
}

/** A course item while editing; `key` identifies rows that have no id yet. */
export interface OnboardingCourseItemDraft {
  key: string;
  id?: string;
  kind: 'COURSE';
  courseId: string;
  title: string;
  image: string | null;
  isAvailable: boolean;
  isRequired: boolean;
}

export interface OnboardingSkillItemDraft {
  key: string;
  id?: string;
  kind: 'SKILL';
  skillId: string;
  name: string;
  icon: string;
  targetLevel: number;
  isAvailable: boolean;
  isRequired: boolean;
}

export type OnboardingItemDraft = OnboardingCourseItemDraft | OnboardingSkillItemDraft;

export interface OnboardingStageDraft {
  key: string;
  id?: string;
  kind: OnboardingPathStageKind;
  title: string;
  description: string;
  items: OnboardingItemDraft[];
}
