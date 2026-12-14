import { classroomio, type InferResponseType } from '$lib/utils/services/api';

export type ListSkillsRequest = typeof classroomio.skills.$get;
export type CreateSkillRequest = typeof classroomio.skills.$post;
export type UpdateSkillRequest = (typeof classroomio.skills)[':skillId']['$put'];
export type DraftSkillRequest = typeof classroomio.skills.draft.$post;
export type ListSkillCoursesRequest = (typeof classroomio.skills)[':skillId']['courses']['$get'];
export type ListSkillCategoriesRequest = typeof classroomio.skills.categories.$get;
export type CreateSkillCategoryRequest = typeof classroomio.skills.categories.$post;
export type UpdateSkillCategoryRequest = (typeof classroomio.skills.categories)[':categoryId']['$put'];
export type DeleteSkillCategoryRequest = (typeof classroomio.skills.categories)[':categoryId']['$delete'];
export type ReorderSkillCategoriesRequest = typeof classroomio.skills.categories.order.$put;
export type ListJobRolesRequest = typeof classroomio.skills.roles.$get;
export type GetJobRoleRequest = (typeof classroomio.skills.roles)[':jobRoleId']['$get'];
export type CreateJobRoleRequest = typeof classroomio.skills.roles.$post;
export type UpdateJobRoleRequest = (typeof classroomio.skills.roles)[':jobRoleId']['$put'];
export type DeleteJobRoleRequest = (typeof classroomio.skills.roles)[':jobRoleId']['$delete'];
export type SetJobRoleEmployeesRequest = (typeof classroomio.skills.roles)[':jobRoleId']['employees']['$put'];
export type GetCourseSkillsRequest = (typeof classroomio.skills.courses)[':courseId']['$get'];
export type SetCourseSkillsRequest = (typeof classroomio.skills.courses)[':courseId']['$put'];
export type GetRoleJourneyRequest = (typeof classroomio.skills.roles)[':jobRoleId']['journey']['$get'];
export type SetMyJobRoleRequest = (typeof classroomio.skills.roles)['me']['$put'];
export type GetMySkillProfileRequest = typeof classroomio.skills.profile.me.$get;
export type GetSkillProfileRequest = (typeof classroomio.skills.profile)[':profileId']['$get'];
export type RateSkillRequest = typeof classroomio.skills.ratings.$post;
export type GetTeamSkillsRequest = typeof classroomio.skills.team.$get;

type SuccessData<TRequest> = Extract<InferResponseType<TRequest>, { success: true }>['data'];

export type Skill = SuccessData<ListSkillsRequest>[number];
export type SkillCategory = SuccessData<ListSkillCategoriesRequest>[number];
export type SkillCourse = SuccessData<ListSkillCoursesRequest>[number];
export type JobRole = SuccessData<ListJobRolesRequest>[number];
export type JobRoleDetail = SuccessData<GetJobRoleRequest>;
export type CourseSkill = SuccessData<GetCourseSkillsRequest>[number];
export type SkillProfile = SuccessData<GetMySkillProfileRequest>;
export type SkillProfileEntry = SkillProfile['skills'][number];
export type SkillRatingHistoryItem = SkillProfile['history'][number];
export type SkillRecommendation = SkillProfile['recommendations'][number];
export type RolePath = SkillProfile['rolePaths'][number];
export type RoleJourney = SuccessData<GetRoleJourneyRequest>;
export type RoleJourneySkill = RoleJourney['skills'][number];
export type RoleJourneyEvidence = NonNullable<RoleJourneySkill['evidence']['latest']>;
export type RoleJourneyScenario = RoleJourney['scenarios'][number];
export type RoleJourneyCourse = RoleJourney['courses'][number];
export type TeamSkills = SuccessData<GetTeamSkillsRequest>;
export type TeamSkillMember = TeamSkills['members'][number];
export type TeamSkillColumn = TeamSkills['columns'][number];

export interface SkillDraft {
  name: string;
  categoryId: string | null;
  icon: string;
  description: string;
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
