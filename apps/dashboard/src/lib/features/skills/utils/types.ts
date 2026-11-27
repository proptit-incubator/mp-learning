import { classroomio, type InferResponseType } from '$lib/utils/services/api';

export type ListSkillsRequest = typeof classroomio.skills.$get;
export type CreateSkillRequest = typeof classroomio.skills.$post;
export type UpdateSkillRequest = (typeof classroomio.skills)[':skillId']['$put'];
export type DraftSkillRequest = typeof classroomio.skills.draft.$post;
export type ListJobRolesRequest = typeof classroomio.skills.roles.$get;
export type GetJobRoleRequest = (typeof classroomio.skills.roles)[':jobRoleId']['$get'];
export type CreateJobRoleRequest = typeof classroomio.skills.roles.$post;
export type UpdateJobRoleRequest = (typeof classroomio.skills.roles)[':jobRoleId']['$put'];
export type DeleteJobRoleRequest = (typeof classroomio.skills.roles)[':jobRoleId']['$delete'];
export type SetJobRoleEmployeesRequest = (typeof classroomio.skills.roles)[':jobRoleId']['employees']['$put'];
export type GetCourseSkillsRequest = (typeof classroomio.skills.courses)[':courseId']['$get'];
export type SetCourseSkillsRequest = (typeof classroomio.skills.courses)[':courseId']['$put'];
export type GetMySkillProfileRequest = typeof classroomio.skills.profile.me.$get;
export type GetMySkillAssessmentHistoryRequest = typeof classroomio.skills.history.me.$get;
export type GetPersonalSkillPlanRequest = typeof classroomio.skills.plan.me.$get;
export type AddPersonalSkillPlanItemRequest = (typeof classroomio.skills.plan.me)[':skillId']['$put'];
export type UpdatePersonalSkillPlanTargetDateRequest = (typeof classroomio.skills.plan.me)[':skillId']['$patch'];
export type RemovePersonalSkillPlanItemRequest = (typeof classroomio.skills.plan.me)[':skillId']['$delete'];
export type GetSkillProfileRequest = (typeof classroomio.skills.profile)[':profileId']['$get'];
export type RateSkillRequest = typeof classroomio.skills.ratings.$post;
export type GetTeamSkillsRequest = typeof classroomio.skills.team.$get;
export type GetTeamTrainingActionsRequest = (typeof classroomio)['learning-paths']['team-actions']['$get'];
export type TeamTrainingActions = SuccessData<GetTeamTrainingActionsRequest>;
export type TeamTrainingStatus = 'overdue' | 'dueSoon' | 'renewing';

type SuccessData<TRequest> = Extract<InferResponseType<TRequest>, { success: true }>['data'];

export type Skill = SuccessData<ListSkillsRequest>[number];
export type JobRole = SuccessData<ListJobRolesRequest>[number];
export type JobRoleDetail = SuccessData<GetJobRoleRequest>;
export type CourseSkill = SuccessData<GetCourseSkillsRequest>[number];
export type SkillProfile = SuccessData<GetMySkillProfileRequest>;
export type SkillAssessmentHistory = SuccessData<GetMySkillAssessmentHistoryRequest>;
export type PersonalSkillPlan = SuccessData<GetPersonalSkillPlanRequest>;
export type SkillProfileEntry = SkillProfile['skills'][number];
export type SkillRatingHistoryItem = SkillProfile['history'][number];
export type SkillRecommendation = SkillProfile['recommendations'][number];
export type TeamSkills = SuccessData<GetTeamSkillsRequest>;
export type TeamSkillMember = TeamSkills['members'][number];
export type TeamSkillColumn = TeamSkills['columns'][number];

export interface SkillDraft {
  name: string;
  category: string;
  icon: string;
  description: string;
  aliases?: string[];
  status?: 'DRAFT' | 'ACTIVE';
  levelDescriptors: string[];
}

export interface JobRoleDraft {
  name: string;
  description: string;
  imageUrl: string;
  salaryMin: number | null;
  salaryMax: number | null;
  jdFileKey: string;
  jdFileName: string;
  skills: { skillId: string; targetLevel: number; isCore: boolean }[];
}
