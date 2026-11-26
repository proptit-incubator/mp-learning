import { BaseApiWithErrors, classroomio } from '$lib/utils/services/api';
import { currentOrg } from '$lib/utils/store/org';
import { get } from 'svelte/store';
import {
  ZJobRoleCreate,
  ZPersonalSkillPlanTargetDate,
  ZSkillCreate,
  type TCourseSkillInput,
  type TSkillTeamQuery
} from '@cio/utils/validation/skills';
import { mapZodErrorsToTranslations } from '$lib/utils/validation';
import { snackbar } from '$features/ui/snackbar/store';
import { presignApi } from '$features/course/api';
import type {
  AddPersonalSkillPlanItemRequest,
  CourseSkill,
  CreateJobRoleRequest,
  CreateSkillRequest,
  DeleteJobRoleRequest,
  DraftSkillRequest,
  GetCourseSkillsRequest,
  GetJobRoleRequest,
  GetMySkillProfileRequest,
  GetPersonalSkillPlanRequest,
  GetSkillProfileRequest,
  GetTeamSkillsRequest,
  JobRole,
  JobRoleDetail,
  JobRoleDraft,
  ListJobRolesRequest,
  ListSkillsRequest,
  RateSkillRequest,
  RemovePersonalSkillPlanItemRequest,
  SetCourseSkillsRequest,
  SetJobRoleEmployeesRequest,
  Skill,
  SkillDraft,
  SkillProfile,
  TeamSkills,
  UpdateJobRoleRequest,
  UpdatePersonalSkillPlanTargetDateRequest,
  UpdateSkillRequest
} from '../utils/types';

function errorCode(result: unknown): string | null {
  if (typeof result === 'object' && result !== null && 'code' in result) {
    return String((result as { code: unknown }).code);
  }

  return null;
}

class SkillsApi extends BaseApiWithErrors {
  skills = $state<Skill[] | null>(null);
  skillsOrgId = $state('');
  private skillsRequestId = 0;
  roles = $state<JobRole[] | null>(null);
  team = $state<TeamSkills | null>(null);
  teamOrgId = $state('');
  private teamRequestId = 0;
  isSaving = $state(false);
  isDrafting = $state(false);
  isLoadingTeam = $state(false);

  async listSkills(includeArchived = false) {
    const organizationId = get(currentOrg).id;
    const requestId = ++this.skillsRequestId;
    if (this.skillsOrgId !== organizationId) {
      this.skills = null;
      this.skillsOrgId = '';
    }

    const isCurrent = () => requestId === this.skillsRequestId && get(currentOrg).id === organizationId;
    return this.execute<ListSkillsRequest>({
      requestFn: () => classroomio.skills.$get({ query: { includeArchived: includeArchived ? 'true' : 'false' } }),
      logContext: 'fetching skills',
      onSuccess: (response) => {
        if (!isCurrent()) return;

        this.skillsOrgId = organizationId;
        this.skills = response.data;
      },
      onError: () => {
        if (!isCurrent()) return;

        this.skillsOrgId = '';
        this.skills = [];
        snackbar.error('skills.errors.load_failed');
      }
    });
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
  async draftSkill(draft: Pick<SkillDraft, 'name' | 'category' | 'description'>, jobContext = '') {
    this.isDrafting = true;
    const result = await this.execute<DraftSkillRequest>({
      requestFn: () => classroomio.skills.draft.$post({ json: { ...draft, jobContext } }),
      logContext: 'drafting skill',
      onError: (error) =>
        snackbar.error(errorCode(error) === 'AI_DISABLED' ? 'skills.errors.ai_disabled' : 'skills.errors.draft_failed')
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
    const organizationId = get(currentOrg).id;
    const result = await this.execute<GetMySkillProfileRequest>({
      requestFn: () => classroomio.skills.profile.me.$get(),
      logContext: 'fetching my skill profile',
      onError: (error) => {
        if (get(currentOrg).id !== organizationId) return;

        if (errorCode(error) !== 'SKILL_PROFILE_NOT_FOUND') snackbar.error('skills.errors.load_failed');
      }
    });

    return result?.data ?? null;
  }

  async loadPersonalPlan(signal?: AbortSignal) {
    let errorKey = 'skills.plan.load_failed';
    const result = await this.execute<GetPersonalSkillPlanRequest>({
      requestFn: () => classroomio.skills.plan.me.$get({}, { init: { signal } }),
      logContext: 'fetching personal skill plan',
      onError: (error) => {
        if (errorCode(error) === 'FORBIDDEN') errorKey = 'skills.plan.unavailable';
      }
    });

    return { plan: result?.data ?? null, errorKey };
  }

  async setPersonalPlanItem(skillId: string, saved: boolean) {
    let errorKey = 'skills.plan.save_failed';
    const onError = (error: unknown) => {
      const code = errorCode(error);
      if (code === 'SKILL_PLAN_LIMIT') errorKey = 'skills.plan.limit_error';
      if (code === 'SKILL_PLAN_SKILL_UNAVAILABLE') errorKey = 'skills.plan.skill_unavailable';
      if (code === 'FORBIDDEN') errorKey = 'skills.plan.unavailable';
    };
    const result = saved
      ? await this.execute<AddPersonalSkillPlanItemRequest>({
          requestFn: () => classroomio.skills.plan.me[':skillId'].$put({ param: { skillId } }),
          logContext: 'adding personal skill plan item',
          onError
        })
      : await this.execute<RemovePersonalSkillPlanItemRequest>({
          requestFn: () => classroomio.skills.plan.me[':skillId'].$delete({ param: { skillId } }),
          logContext: 'removing personal skill plan item',
          onError
        });

    return { plan: result?.data ?? null, errorKey };
  }

  async setPersonalPlanTargetDate(skillId: string, targetDate: string | null) {
    const parsed = ZPersonalSkillPlanTargetDate.safeParse({ targetDate });
    if (!parsed.success) return { plan: null, errorKey: 'skills.plan.date_invalid' };

    let errorKey = 'skills.plan.date_save_failed';
    const result = await this.execute<UpdatePersonalSkillPlanTargetDateRequest>({
      requestFn: () => classroomio.skills.plan.me[':skillId'].$patch({ param: { skillId }, json: parsed.data }),
      logContext: 'updating personal skill target date',
      onError: (error) => {
        const code = errorCode(error);
        if (code === 'SKILL_PLAN_SKILL_UNAVAILABLE') errorKey = 'skills.plan.date_skill_unavailable';
        if (code === 'FORBIDDEN') errorKey = 'skills.plan.unavailable';
      }
    });

    return { plan: result?.data ?? null, errorKey };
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

  async loadTeam(filter: TSkillTeamQuery = {}): Promise<TeamSkills | null> {
    const organizationId = get(currentOrg).id;
    const requestId = ++this.teamRequestId;
    this.isLoadingTeam = true;
    let loadedTeam: TeamSkills | null = null;
    await this.execute<GetTeamSkillsRequest>({
      requestFn: () => classroomio.skills.team.$get({ query: filter }),
      logContext: 'fetching team skills',
      onSuccess: (response) => {
        if (requestId !== this.teamRequestId || get(currentOrg).id !== organizationId) return;

        this.teamOrgId = organizationId;
        this.team = response.data;
        loadedTeam = this.team;
      },
      onError: () => {
        if (requestId !== this.teamRequestId || get(currentOrg).id !== organizationId) return;

        this.teamOrgId = '';
        this.team = null;
        snackbar.error('skills.errors.load_failed');
      }
    });
    if (requestId !== this.teamRequestId) return null;

    this.isLoadingTeam = false;
    return get(currentOrg).id === organizationId ? loadedTeam : null;
  }
}

export const skillsApi = new SkillsApi();
