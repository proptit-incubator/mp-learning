import { BaseApiWithErrors, classroomio } from '$lib/utils/services/api';
import {
  ZJobRoleCreate,
  ZSkillCreate,
  type TCourseSkillInput,
  type TSkillTeamQuery
} from '@cio/utils/validation/skills';
import { mapZodErrorsToTranslations } from '$lib/utils/validation';
import { snackbar } from '$features/ui/snackbar/store';
import { presignApi } from '$features/course/api';
import type {
  CourseSkill,
  CreateJobRoleRequest,
  CreateSkillCategoryRequest,
  CreateSkillRequest,
  DeleteJobRoleRequest,
  DeleteSkillCategoryRequest,
  DraftSkillRequest,
  GetCourseSkillsRequest,
  GetJobRoleRequest,
  GetMySkillProfileRequest,
  GetRoleJourneyRequest,
  GetSkillProfileRequest,
  GetTeamSkillsRequest,
  JobRole,
  JobRoleDetail,
  JobRoleDraft,
  ListJobRolesRequest,
  ListSkillCategoriesRequest,
  ListSkillCoursesRequest,
  ListSkillsRequest,
  RateSkillRequest,
  ReorderSkillCategoriesRequest,
  RoleJourney,
  SetCourseSkillsRequest,
  SetJobRoleEmployeesRequest,
  SetMyJobRoleRequest,
  Skill,
  SkillCategory,
  SkillCourse,
  SkillDraft,
  SkillProfile,
  TeamSkills,
  UpdateJobRoleRequest,
  UpdateSkillCategoryRequest,
  UpdateSkillRequest
} from '../utils/types';

const DRAFT_ERROR_KEYS: Record<string, string> = {
  AI_DISABLED: 'skills.errors.ai_disabled',
  AI_NOT_CONFIGURED: 'skills.errors.ai_not_configured',
  PRACTICE_AI_NOT_CONFIGURED: 'skills.errors.ai_not_configured',
  TOKEN_LIMIT_REACHED: 'skills.errors.ai_limit_reached',
  USER_AI_LIMIT_REACHED: 'skills.errors.ai_limit_reached'
};

function errorCode(result: unknown): string | null {
  if (typeof result === 'object' && result !== null && 'code' in result) {
    return String((result as { code: unknown }).code);
  }

  return null;
}

class SkillsApi extends BaseApiWithErrors {
  skills = $state<Skill[] | null>(null);
  categories = $state<SkillCategory[] | null>(null);
  roles = $state<JobRole[] | null>(null);
  myProfile = $state<SkillProfile | null>(null);
  team = $state<TeamSkills | null>(null);
  isSaving = $state(false);
  isDrafting = $state(false);
  isLoadingTeam = $state(false);

  async listSkills(includeArchived = false) {
    return this.execute<ListSkillsRequest>({
      requestFn: () => classroomio.skills.$get({ query: { includeArchived: includeArchived ? 'true' : 'false' } }),
      logContext: 'fetching skills',
      onSuccess: (response) => {
        this.skills = response.data;
      },
      onError: () => {
        this.skills = [];
        snackbar.error('skills.errors.load_failed');
      }
    });
  }

  async listCategories() {
    return this.execute<ListSkillCategoriesRequest>({
      requestFn: () => classroomio.skills.categories.$get(),
      logContext: 'fetching skill categories',
      onSuccess: (response) => {
        this.categories = response.data;
      },
      onError: () => {
        this.categories = [];
        snackbar.error('skills.errors.load_failed');
      }
    });
  }

  private reportCategoryError(result: unknown) {
    snackbar.error(
      errorCode(result) === 'SKILL_CATEGORY_NAME_TAKEN' ? 'skills.categories.name_taken' : 'skills.errors.save_failed'
    );
  }

  /** Creates or renames a category. Resolves true when saved. */
  async saveCategory(categoryId: string | null, name: string): Promise<boolean> {
    this.isSaving = true;
    const result = categoryId
      ? await this.execute<UpdateSkillCategoryRequest>({
          requestFn: () =>
            classroomio.skills.categories[':categoryId'].$put({ param: { categoryId }, json: { name } }),
          logContext: 'renaming skill category',
          onError: (error) => this.reportCategoryError(error)
        })
      : await this.execute<CreateSkillCategoryRequest>({
          requestFn: () => classroomio.skills.categories.$post({ json: { name } }),
          logContext: 'creating skill category',
          onError: (error) => this.reportCategoryError(error)
        });
    this.isSaving = false;
    if (!result) return false;

    await Promise.all([this.listCategories(), this.listSkills(true)]);

    return true;
  }

  async deleteCategory(categoryId: string): Promise<boolean> {
    const result = await this.execute<DeleteSkillCategoryRequest>({
      requestFn: () => classroomio.skills.categories[':categoryId'].$delete({ param: { categoryId } }),
      logContext: 'deleting skill category',
      onError: () => snackbar.error('skills.errors.save_failed')
    });
    if (!result) return false;

    snackbar.success('skills.categories.deleted');
    await Promise.all([this.listCategories(), this.listSkills(true)]);

    return true;
  }

  async reorderCategories(categoryIds: string[]) {
    await this.execute<ReorderSkillCategoriesRequest>({
      requestFn: () => classroomio.skills.categories.order.$put({ json: { categoryIds } }),
      logContext: 'reordering skill categories',
      onSuccess: (response) => {
        this.categories = response.data;
      },
      onError: () => snackbar.error('skills.errors.save_failed')
    });
  }

  async listSkillCourses(skillId: string): Promise<SkillCourse[]> {
    const result = await this.execute<ListSkillCoursesRequest>({
      requestFn: () => classroomio.skills[':skillId'].courses.$get({ param: { skillId } }),
      logContext: 'fetching skill courses'
    });

    return result?.data ?? [];
  }

  async listRoles() {
    return this.execute<ListJobRolesRequest>({
      requestFn: () => classroomio.skills.roles.$get(),
      logContext: 'fetching job roles',
      onSuccess: (response) => {
        this.roles = response.data;
      },
      onError: () => {
        this.roles = [];
        snackbar.error('skills.errors.load_failed');
      }
    });
  }

  private reportSaveError(result: unknown) {
    const code = errorCode(result);
    if (code === 'SKILL_NAME_TAKEN' || code === 'JOB_ROLE_NAME_TAKEN') {
      this.errors = { name: 'skills.errors.name_taken' };

      return;
    }

    snackbar.error('skills.errors.save_failed');
  }

  /** Creates or updates a skill. Resolves true when saved. */
  async saveSkill(skillId: string | null, draft: SkillDraft): Promise<boolean> {
    const parsed = ZSkillCreate.safeParse(draft);
    if (!parsed.success) {
      this.errors = mapZodErrorsToTranslations(parsed.error);

      return false;
    }

    this.isSaving = true;
    const result = skillId
      ? await this.execute<UpdateSkillRequest>({
          requestFn: () => classroomio.skills[':skillId'].$put({ param: { skillId }, json: parsed.data }),
          logContext: 'updating skill',
          onError: (error) => this.reportSaveError(error)
        })
      : await this.execute<CreateSkillRequest>({
          requestFn: () => classroomio.skills.$post({ json: parsed.data }),
          logContext: 'creating skill',
          onError: (error) => this.reportSaveError(error)
        });
    this.isSaving = false;

    if (!result) return false;

    snackbar.success('skills.library.saved');
    await this.listSkills(true);

    return true;
  }

  /** Uploads a job description file and returns its storage key, or null after reporting the failure. */
  async uploadJobDescription(file: File): Promise<string | null> {
    const target = await presignApi.getDocumentUploadUrl(file.name, file.type, file.size);
    const uploaded = target
      ? await fetch(target.url, { method: 'PUT', body: file, headers: { 'Content-Type': file.type } }).catch(() => null)
      : null;
    if (!target || !uploaded?.ok) {
      snackbar.error('skills.roles.form.jd_failed');

      return null;
    }

    return target.fileKey;
  }

  async openJobDescription(fileKey: string) {
    const urls = await presignApi.getDocumentDownloadUrls([fileKey]);
    const url = urls[fileKey];
    if (!url) {
      snackbar.error('skills.roles.jd_unavailable');

      return;
    }

    window.open(url, '_blank', 'noopener');
  }

  async setSkillArchived(skillId: string, archived: boolean) {
    const result = await this.execute<UpdateSkillRequest>({
      requestFn: () =>
        classroomio.skills[':skillId'].$put({
          param: { skillId },
          json: { status: archived ? 'ARCHIVED' : 'ACTIVE' }
        }),
      logContext: 'archiving skill',
      onError: () => snackbar.error('skills.errors.save_failed')
    });
    if (result) await this.listSkills(true);
  }

  /** Asks AI for a description and four level descriptors. Resolves null after showing an error. */
  async draftSkill(draft: { name: string; categoryName: string; description: string }, jobContext = '') {
    this.isDrafting = true;
    const result = await this.execute<DraftSkillRequest>({
      requestFn: () => classroomio.skills.draft.$post({ json: { ...draft, jobContext } }),
      logContext: 'drafting skill',
      onError: (error) => snackbar.error(DRAFT_ERROR_KEYS[errorCode(error) ?? ''] ?? 'skills.errors.draft_failed')
    });
    this.isDrafting = false;

    return result?.data ?? null;
  }

  async getRole(jobRoleId: string): Promise<JobRoleDetail | null> {
    const result = await this.execute<GetJobRoleRequest>({
      requestFn: () => classroomio.skills.roles[':jobRoleId'].$get({ param: { jobRoleId } }),
      logContext: 'fetching job role',
      onError: () => snackbar.error('skills.errors.load_failed')
    });

    return result?.data ?? null;
  }

  /** Creates or updates a job role. Resolves true when saved. */
  async saveRole(jobRoleId: string | null, draft: JobRoleDraft): Promise<boolean> {
    const parsed = ZJobRoleCreate.safeParse(draft);
    if (!parsed.success) {
      this.errors = mapZodErrorsToTranslations(parsed.error);

      return false;
    }

    this.isSaving = true;
    const result = jobRoleId
      ? await this.execute<UpdateJobRoleRequest>({
          requestFn: () => classroomio.skills.roles[':jobRoleId'].$put({ param: { jobRoleId }, json: parsed.data }),
          logContext: 'updating job role',
          onError: (error) => this.reportSaveError(error)
        })
      : await this.execute<CreateJobRoleRequest>({
          requestFn: () => classroomio.skills.roles.$post({ json: parsed.data }),
          logContext: 'creating job role',
          onError: (error) => this.reportSaveError(error)
        });
    this.isSaving = false;

    if (!result) return false;

    snackbar.success('skills.roles.saved');
    await this.listRoles();

    return true;
  }

  async deleteRole(jobRoleId: string): Promise<boolean> {
    const result = await this.execute<DeleteJobRoleRequest>({
      requestFn: () => classroomio.skills.roles[':jobRoleId'].$delete({ param: { jobRoleId } }),
      logContext: 'deleting job role',
      onError: () => snackbar.error('skills.errors.save_failed')
    });
    if (!result) return false;

    snackbar.success('skills.roles.deleted');
    await this.listRoles();

    return true;
  }

  async setRoleEmployees(jobRoleId: string, add: string[], remove: string[]): Promise<boolean> {
    this.isSaving = true;
    const result = await this.execute<SetJobRoleEmployeesRequest>({
      requestFn: () =>
        classroomio.skills.roles[':jobRoleId'].employees.$put({ param: { jobRoleId }, json: { add, remove } }),
      logContext: 'assigning job role',
      onError: () => snackbar.error('skills.errors.save_failed')
    });
    this.isSaving = false;
    if (!result) return false;

    snackbar.success('skills.roles.members_saved');
    await this.listRoles();

    return true;
  }

  async getCourseSkills(courseId: string): Promise<CourseSkill[]> {
    const result = await this.execute<GetCourseSkillsRequest>({
      requestFn: () => classroomio.skills.courses[':courseId'].$get({ param: { courseId } }),
      logContext: 'fetching course skills'
    });

    return result?.data ?? [];
  }

  async setCourseSkills(courseId: string, skills: TCourseSkillInput[]): Promise<CourseSkill[] | null> {
    this.isSaving = true;
    const result = await this.execute<SetCourseSkillsRequest>({
      requestFn: () => classroomio.skills.courses[':courseId'].$put({ param: { courseId }, json: { skills } }),
      logContext: 'saving course skills',
      onSuccess: () => snackbar.success('skills.course.saved'),
      onError: () => snackbar.error('skills.errors.save_failed')
    });
    this.isSaving = false;

    return result?.data ?? null;
  }

  async loadMyProfile() {
    return this.execute<GetMySkillProfileRequest>({
      requestFn: () => classroomio.skills.profile.me.$get(),
      logContext: 'fetching my skill profile',
      onSuccess: (response) => {
        this.myProfile = response.data;
      },
      onError: (error) => {
        this.myProfile = null;
        if (errorCode(error) !== 'SKILL_PROFILE_NOT_FOUND') snackbar.error('skills.errors.load_failed');
      }
    });
  }

  /** One job role's journey for the signed-in person, or null when it cannot be loaded. */
  async getRoleJourney(jobRoleId: string): Promise<RoleJourney | null> {
    const result = await this.execute<GetRoleJourneyRequest>({
      requestFn: () => classroomio.skills.roles[':jobRoleId'].journey.$get({ param: { jobRoleId } }),
      logContext: 'fetching job role journey',
      onError: (error) => {
        const code = errorCode(error);
        if (code !== 'SKILL_PROFILE_NOT_FOUND' && code !== 'JOB_ROLE_NOT_FOUND') snackbar.error('skills.errors.load_failed');
      }
    });

    return result?.data ?? null;
  }

  /** Sets the signed-in person's target job role, or clears it with null. */
  async setMyJobRole(jobRoleId: string | null): Promise<boolean> {
    this.isSaving = true;
    const result = await this.execute<SetMyJobRoleRequest>({
      requestFn: () => classroomio.skills.roles.me.$put({ json: { jobRoleId } }),
      logContext: 'setting target job role',
      onSuccess: () => snackbar.success(jobRoleId ? 'skills.target.saved' : 'skills.target.cleared'),
      onError: () => snackbar.error('skills.errors.save_failed')
    });
    this.isSaving = false;

    return Boolean(result);
  }

  async getProfile(profileId: string): Promise<SkillProfile | null> {
    const result = await this.execute<GetSkillProfileRequest>({
      requestFn: () => classroomio.skills.profile[':profileId'].$get({ param: { profileId } }),
      logContext: 'fetching skill profile',
      onError: () => snackbar.error('skills.errors.profile_unavailable')
    });

    return result?.data ?? null;
  }

  async rate(profileId: string, skillId: string, level: number, comment: string): Promise<boolean> {
    this.isSaving = true;
    const result = await this.execute<RateSkillRequest>({
      requestFn: () => classroomio.skills.ratings.$post({ json: { profileId, skillId, level, comment } }),
      logContext: 'rating skill',
      onSuccess: () => snackbar.success('skills.rating.saved'),
      onError: () => snackbar.error('skills.errors.save_failed')
    });
    this.isSaving = false;

    return Boolean(result);
  }

  async loadTeam(filter: TSkillTeamQuery = {}) {
    this.isLoadingTeam = true;
    await this.execute<GetTeamSkillsRequest>({
      requestFn: () => classroomio.skills.team.$get({ query: filter }),
      logContext: 'fetching team skills',
      onSuccess: (response) => {
        this.team = response.data;
      },
      onError: () => {
        this.team = null;
        snackbar.error('skills.errors.load_failed');
      }
    });
    this.isLoadingTeam = false;
  }
}

export const skillsApi = new SkillsApi();
