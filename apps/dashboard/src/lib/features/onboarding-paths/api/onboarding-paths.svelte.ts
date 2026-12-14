import { BaseApiWithErrors, classroomio } from '$lib/utils/services/api';
import {
  ZOnboardingPathCreate,
  ZOnboardingPathUpdate,
  type TOnboardingPathMembersUpdate,
  type TOnboardingPathStructure
} from '@cio/utils/validation/onboarding-path';
import { mapZodErrorsToTranslations } from '$lib/utils/validation';
import { snackbar } from '$features/ui/snackbar/store';
import type {
  CreateOnboardingPathRequest,
  DeleteOnboardingPathRequest,
  ExploreOnboardingPathsRequest,
  ExploredOnboardingPath,
  GetOnboardingPathReportRequest,
  GetOnboardingPathsAnalyticsRequest,
  GetMyOnboardingPathRequest,
  GetOnboardingPathRequest,
  JoinOnboardingPathRequest,
  LeaveOnboardingPathRequest,
  ListMyOnboardingPathsRequest,
  ListOnboardingPathMembersRequest,
  ListOnboardingPathsRequest,
  MyOnboardingPath,
  MyOnboardingPathSummary,
  OnboardingPathDetail,
  OnboardingPathMember,
  OnboardingPathMetaDraft,
  OnboardingPathReport,
  OnboardingPathsAnalytics,
  OnboardingPathSummary,
  SaveOnboardingPathStructureRequest,
  UpdateOnboardingPathMembersRequest,
  UpdateOnboardingPathRequest
} from '../utils/types';

function isNotFound(result: unknown): boolean {
  return (
    typeof result === 'object' && result !== null && 'code' in result && result.code === 'ONBOARDING_PATH_NOT_FOUND'
  );
}

class OnboardingPathsApi extends BaseApiWithErrors {
  paths = $state<OnboardingPathSummary[] | null>(null);
  myPaths = $state<MyOnboardingPathSummary[] | null>(null);
  explorePaths = $state<ExploredOnboardingPath[] | null>(null);
  joiningPathId = $state<string | null>(null);
  myPathLoadFailed = $state(false);
  isSaving = $state(false);

  async listPaths() {
    return this.execute<ListOnboardingPathsRequest>({
      requestFn: () => classroomio['onboarding-paths'].$get(),
      logContext: 'fetching onboarding paths',
      onSuccess: (response) => {
        this.paths = response.data;
      },
      onError: () => {
        this.paths = [];
        snackbar.error('onboarding_paths.errors.load_failed');
      }
    });
  }

  /** Creates a path with its default stages. Resolves its id, or null when it was not created. */
  async createPath(draft: OnboardingPathMetaDraft): Promise<string | null> {
    const parsed = ZOnboardingPathCreate.safeParse(draft);
    if (!parsed.success) {
      this.errors = mapZodErrorsToTranslations(parsed.error);

      return null;
    }

    this.isSaving = true;
    const result = await this.execute<CreateOnboardingPathRequest>({
      requestFn: () => classroomio['onboarding-paths'].$post({ json: parsed.data }),
      logContext: 'creating onboarding path',
      onError: () => snackbar.error('onboarding_paths.errors.save_failed')
    });
    this.isSaving = false;

    if (!result?.data) return null;

    snackbar.success('onboarding_paths.toasts.created');

    return result.data.id;
  }

  async getPath(pathId: string): Promise<OnboardingPathDetail | null> {
    const result = await this.execute<GetOnboardingPathRequest>({
      requestFn: () => classroomio['onboarding-paths'][':pathId'].$get({ param: { pathId } }),
      logContext: 'fetching onboarding path',
      onError: () => snackbar.error('onboarding_paths.errors.load_failed')
    });

    return result?.data ?? null;
  }

  async updatePath(pathId: string, draft: OnboardingPathMetaDraft): Promise<boolean> {
    const parsed = ZOnboardingPathUpdate.safeParse(draft);
    if (!parsed.success) {
      this.errors = mapZodErrorsToTranslations(parsed.error);

      return false;
    }

    const result = await this.execute<UpdateOnboardingPathRequest>({
      requestFn: () => classroomio['onboarding-paths'][':pathId'].$put({ param: { pathId }, json: parsed.data }),
      logContext: 'updating onboarding path',
      onError: () => snackbar.error('onboarding_paths.errors.save_failed')
    });

    return Boolean(result);
  }

  async deletePath(pathId: string): Promise<boolean> {
    this.isSaving = true;
    const result = await this.execute<DeleteOnboardingPathRequest>({
      requestFn: () => classroomio['onboarding-paths'][':pathId'].$delete({ param: { pathId } }),
      logContext: 'deleting onboarding path',
      onError: () => snackbar.error('onboarding_paths.errors.save_failed')
    });
    this.isSaving = false;
    if (!result) return false;

    snackbar.success('onboarding_paths.toasts.deleted');
    await this.listPaths();

    return true;
  }

  /** Saves details and structure together. Resolves the saved path, or null after reporting the failure. */
  async savePath(
    pathId: string,
    draft: OnboardingPathMetaDraft,
    structure: TOnboardingPathStructure
  ): Promise<OnboardingPathDetail | null> {
    this.isSaving = true;
    const metaSaved = await this.updatePath(pathId, draft);
    const result = metaSaved
      ? await this.execute<SaveOnboardingPathStructureRequest>({
          requestFn: () =>
            classroomio['onboarding-paths'][':pathId'].structure.$put({ param: { pathId }, json: structure }),
          logContext: 'saving onboarding path structure',
          onError: () => snackbar.error('onboarding_paths.errors.save_failed')
        })
      : undefined;
    this.isSaving = false;

    if (!result?.data) return null;

    snackbar.success('onboarding_paths.toasts.saved');

    return result.data;
  }

  async listMembers(pathId: string): Promise<OnboardingPathMember[] | null> {
    const result = await this.execute<ListOnboardingPathMembersRequest>({
      requestFn: () => classroomio['onboarding-paths'][':pathId'].members.$get({ param: { pathId } }),
      logContext: 'fetching onboarding path members',
      onError: () => snackbar.error('onboarding_paths.errors.load_failed')
    });

    return result?.data ?? null;
  }

  /** One path's report; resolves null after reporting a failure. */
  async getReport(pathId: string): Promise<OnboardingPathReport | null> {
    const result = await this.execute<GetOnboardingPathReportRequest>({
      requestFn: () => classroomio['onboarding-paths'][':pathId'].report.$get({ param: { pathId } }),
      logContext: 'fetching learning path report',
      onError: () => snackbar.error('onboarding_paths.errors.load_failed')
    });

    return result?.data ?? null;
  }

  /** Every path's standing for the analytics page, optionally for one department (`none` for no department). */
  async getAnalytics(departmentId = ''): Promise<OnboardingPathsAnalytics | null> {
    const query = departmentId ? { departmentId } : {};
    const result = await this.execute<GetOnboardingPathsAnalyticsRequest>({
      requestFn: () => classroomio['onboarding-paths'].analytics.$get({ query }),
      logContext: 'fetching learning path analytics'
    });

    return result?.data ?? null;
  }

  async updateMembers(pathId: string, change: TOnboardingPathMembersUpdate): Promise<boolean> {
    this.isSaving = true;
    const result = await this.execute<UpdateOnboardingPathMembersRequest>({
      requestFn: () => classroomio['onboarding-paths'][':pathId'].members.$put({ param: { pathId }, json: change }),
      logContext: 'updating onboarding path members',
      onError: () => snackbar.error('onboarding_paths.errors.save_failed')
    });
    this.isSaving = false;
    if (!result) return false;

    snackbar.success('onboarding_paths.toasts.members_saved');

    return true;
  }

  async listMine() {
    return this.execute<ListMyOnboardingPathsRequest>({
      requestFn: () => classroomio['onboarding-paths'].me.$get(),
      logContext: 'fetching my onboarding paths',
      onSuccess: (response) => {
        this.myPaths = response.data;
      },
      onError: () => {
        this.myPaths = [];
        snackbar.error('onboarding_paths.errors.load_failed');
      }
    });
  }

  /** Loads one of the signed-in learner's paths. Resolves null when it is missing or fails; a failure also sets `myPathLoadFailed`. */
  async getMine(pathId: string): Promise<MyOnboardingPath | null> {
    this.myPathLoadFailed = false;
    const result = await this.execute<GetMyOnboardingPathRequest>({
      requestFn: () => classroomio['onboarding-paths'].me[':pathId'].$get({ param: { pathId } }),
      logContext: 'fetching my onboarding path',
      onError: (error) => {
        this.myPathLoadFailed = !isNotFound(error);
      }
    });

    return result?.data ?? null;
  }

  async listExplore() {
    return this.execute<ExploreOnboardingPathsRequest>({
      requestFn: () => classroomio['onboarding-paths'].explore.$get(),
      logContext: 'fetching open learning paths',
      onSuccess: (response) => {
        this.explorePaths = response.data;
      },
      onError: () => {
        this.explorePaths = [];
        snackbar.error('onboarding_paths.errors.load_failed');
      }
    });
  }

  /** Joins an open path. Resolves the joined path, or null after reporting the failure. */
  async joinPath(pathId: string): Promise<MyOnboardingPath | null> {
    this.joiningPathId = pathId;
    const result = await this.execute<JoinOnboardingPathRequest>({
      requestFn: () => classroomio['onboarding-paths'].me[':pathId'].join.$post({ param: { pathId } }),
      logContext: 'joining learning path',
      onError: () => snackbar.error('onboarding_paths.errors.join_failed')
    });
    this.joiningPathId = null;
    if (!result?.data) return null;

    snackbar.success('onboarding_paths.toasts.joined');

    return result.data;
  }

  async leavePath(pathId: string): Promise<boolean> {
    this.isSaving = true;
    const result = await this.execute<LeaveOnboardingPathRequest>({
      requestFn: () => classroomio['onboarding-paths'].me[':pathId'].$delete({ param: { pathId } }),
      logContext: 'leaving learning path',
      onError: () => snackbar.error('onboarding_paths.errors.leave_failed')
    });
    this.isSaving = false;
    if (!result) return false;

    snackbar.success('onboarding_paths.toasts.left');

    return true;
  }
}

export const onboardingPathsApi = new OnboardingPathsApi();
