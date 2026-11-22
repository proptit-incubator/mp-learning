import * as z from 'zod';

export const SKILL_LEVELS = [1, 2, 3, 4] as const;
export const SKILL_LEVEL_COUNT = SKILL_LEVELS.length;
export const ZSkillLevel = z.number().int().min(1).max(4);

export const SKILL_STATUSES = ['ACTIVE', 'ARCHIVED'] as const;
export type TSkillStatus = (typeof SKILL_STATUSES)[number];

/** Rating sources, strongest first: the displayed level comes from the first source that has a usable rating. */
export const SKILL_RATING_SOURCES = ['REVIEW', 'PRACTICE', 'MANAGER', 'SELF'] as const;
export type TSkillRatingSource = (typeof SKILL_RATING_SOURCES)[number];

export const SKILL_MAX_PER_ROLE = 30;
export const SKILL_MAX_PER_COURSE = 12;
export const SKILL_MAX_PER_SCENARIO = 6;

const ZLevelDescriptors = z.array(z.string().trim().max(600)).length(SKILL_LEVEL_COUNT);

export const ZSkillParam = z.object({
  skillId: z.uuid()
});
export type TSkillParam = z.infer<typeof ZSkillParam>;

export const ZSkillCreate = z.object({
  name: z.string().trim().min(1).max(120),
  category: z.string().trim().max(60).default(''),
  description: z.string().trim().max(1000).default(''),
  levelDescriptors: ZLevelDescriptors.default(['', '', '', ''])
});
export type TSkillCreate = z.infer<typeof ZSkillCreate>;

export const ZSkillUpdate = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  category: z.string().trim().max(60).optional(),
  description: z.string().trim().max(1000).optional(),
  levelDescriptors: ZLevelDescriptors.optional(),
  status: z.enum(SKILL_STATUSES).optional()
});
export type TSkillUpdate = z.infer<typeof ZSkillUpdate>;

export const ZSkillDraftRequest = z.object({
  name: z.string().trim().min(1).max(120),
  category: z.string().trim().max(60).default(''),
  description: z.string().trim().max(1000).default(''),
  jobContext: z.string().trim().max(300).default('')
});
export type TSkillDraftRequest = z.infer<typeof ZSkillDraftRequest>;

export const ZSkillDraft = z.object({
  description: z.string().describe('Mô tả kỹ năng trong 1–2 câu, tiếng Việt'),
  levelDescriptors: z
    .array(z.string())
    .length(SKILL_LEVEL_COUNT)
    .describe(
      'Đúng 4 câu mô tả hành vi quan sát được, theo thứ tự mức 1 Đang học, 2 Cơ bản, 3 Thành thạo, 4 Xuất sắc'
    )
});
export type TSkillDraft = z.infer<typeof ZSkillDraft>;

export const ZJobRoleParam = z.object({
  jobRoleId: z.uuid()
});
export type TJobRoleParam = z.infer<typeof ZJobRoleParam>;

export const ZJobRoleSkillInput = z.object({
  skillId: z.uuid(),
  targetLevel: ZSkillLevel,
  isCore: z.boolean().default(true)
});
export type TJobRoleSkillInput = z.infer<typeof ZJobRoleSkillInput>;

export const ZJobRoleCreate = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(1000).default(''),
  skills: z.array(ZJobRoleSkillInput).max(SKILL_MAX_PER_ROLE).default([])
});
export type TJobRoleCreate = z.infer<typeof ZJobRoleCreate>;

export const ZJobRoleUpdate = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(1000).optional(),
  skills: z.array(ZJobRoleSkillInput).max(SKILL_MAX_PER_ROLE).optional()
});
export type TJobRoleUpdate = z.infer<typeof ZJobRoleUpdate>;

export const ZJobRoleEmployeesUpdate = z.object({
  add: z.array(z.uuid()).max(2000).default([]),
  remove: z.array(z.uuid()).max(2000).default([])
});
export type TJobRoleEmployeesUpdate = z.infer<typeof ZJobRoleEmployeesUpdate>;

export const ZCourseSkillsParam = z.object({
  courseId: z.uuid()
});
export type TCourseSkillsParam = z.infer<typeof ZCourseSkillsParam>;

export const ZCourseSkillInput = z.object({
  skillId: z.uuid(),
  level: ZSkillLevel
});
export type TCourseSkillInput = z.infer<typeof ZCourseSkillInput>;

export const ZCourseSkillsUpdate = z.object({
  skills: z.array(ZCourseSkillInput).max(SKILL_MAX_PER_COURSE)
});
export type TCourseSkillsUpdate = z.infer<typeof ZCourseSkillsUpdate>;

export const ZSkillProfileParam = z.object({
  profileId: z.uuid()
});
export type TSkillProfileParam = z.infer<typeof ZSkillProfileParam>;

export const ZSkillRatingCreate = z.object({
  profileId: z.uuid(),
  skillId: z.uuid(),
  level: ZSkillLevel,
  comment: z.string().trim().max(500).default('')
});
export type TSkillRatingCreate = z.infer<typeof ZSkillRatingCreate>;

export const ZSkillTeamQuery = z.object({
  jobRoleId: z.uuid().optional(),
  departmentId: z.uuid().optional()
});
export type TSkillTeamQuery = z.infer<typeof ZSkillTeamQuery>;

export const ZPracticeSkillAssessment = z.object({
  skillId: z.uuid(),
  level: ZSkillLevel,
  evidence: z.string(),
  comment: z.string(),
  betterLine: z.string().optional()
});
export type TPracticeSkillAssessment = z.infer<typeof ZPracticeSkillAssessment>;

export const ZPracticeSkillLevelInput = z.object({
  skillId: z.uuid(),
  level: ZSkillLevel
});
export type TPracticeSkillLevelInput = z.infer<typeof ZPracticeSkillLevelInput>;
