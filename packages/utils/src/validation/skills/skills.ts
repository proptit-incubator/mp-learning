import * as z from 'zod';

export const SKILL_LEVELS = [1, 2, 3, 4] as const;
export const SKILL_LEVEL_COUNT = SKILL_LEVELS.length;
export const ZSkillLevel = z.number().int().min(1).max(4);

export const SKILL_STATUSES = ['ACTIVE', 'ARCHIVED'] as const;
export type TSkillStatus = (typeof SKILL_STATUSES)[number];

/** Rating sources, strongest first: the displayed level comes from the first source that has a usable rating. */
export const SKILL_RATING_SOURCES = ['REVIEW', 'PRACTICE', 'MANAGER', 'EXERCISE', 'COURSE', 'SELF'] as const;
export type TSkillRatingSource = (typeof SKILL_RATING_SOURCES)[number];

/** Sources written by learning activity: finishing a course or passing a skill exercise. */
export const SKILL_LEARNING_SOURCES: readonly TSkillRatingSource[] = ['EXERCISE', 'COURSE'];

/** The highest level learning activity alone can award; higher levels need a practice call or a reviewer. */
export const SKILL_LEARNING_LEVEL_CAP = 2;

/** Sources that observe behavior on a call. Only these count toward readiness for a job role. */
export const SKILL_VERIFIED_SOURCES: readonly TSkillRatingSource[] = ['REVIEW', 'PRACTICE'];

/** Icons a skill can carry, as Lucide icon names. An empty icon means the skill shows the default one. */
export const SKILL_ICONS = [
  'target',
  'ear',
  'message-circle',
  'megaphone',
  'smile',
  'heart-handshake',
  'flame',
  'handshake',
  'door-open',
  'badge-dollar-sign',
  'lightbulb',
  'search',
  'list-checks',
  'shield-check',
  'scale',
  'package',
  'monitor',
  'calculator',
  'phone',
  'headset',
  'clock',
  'zap',
  'pen-line',
  'users-round',
  'graduation-cap',
  'sparkles'
] as const;
export type TSkillIcon = (typeof SKILL_ICONS)[number];
const ZSkillIcon = z.enum(SKILL_ICONS).or(z.literal(''));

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
  categoryId: z.uuid().nullable().default(null),
  icon: ZSkillIcon.default(''),
  description: z.string().trim().max(1000).default(''),
  levelDescriptors: ZLevelDescriptors.default(['', '', '', ''])
});
export type TSkillCreate = z.infer<typeof ZSkillCreate>;

export const ZSkillUpdate = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  categoryId: z.uuid().nullable().optional(),
  icon: ZSkillIcon.optional(),
  description: z.string().trim().max(1000).optional(),
  levelDescriptors: ZLevelDescriptors.optional(),
  status: z.enum(SKILL_STATUSES).optional()
});
export type TSkillUpdate = z.infer<typeof ZSkillUpdate>;

export const ZSkillCategoryParam = z.object({
  categoryId: z.uuid()
});
export type TSkillCategoryParam = z.infer<typeof ZSkillCategoryParam>;

export const ZSkillCategoryUpsert = z.object({
  name: z.string().trim().min(1).max(60)
});
export type TSkillCategoryUpsert = z.infer<typeof ZSkillCategoryUpsert>;

export const ZSkillCategoryOrder = z.object({
  categoryIds: z.array(z.uuid()).min(1).max(100)
});
export type TSkillCategoryOrder = z.infer<typeof ZSkillCategoryOrder>;

export const ZSkillDraftRequest = z.object({
  name: z.string().trim().min(1).max(120),
  categoryName: z.string().trim().max(60).default(''),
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

/** Monthly income in VND. */
const ZSalary = z.number().int().min(0).max(2_000_000_000).nullable();

function isSalaryRangeOrdered(role: { salaryMin?: number | null; salaryMax?: number | null }): boolean {
  return role.salaryMin == null || role.salaryMax == null || role.salaryMax >= role.salaryMin;
}

const SALARY_RANGE_ISSUE = { path: ['salaryMax'], message: 'Maximum income must not be below the minimum' };

export const ZJobRoleCreate = z
  .object({
    name: z.string().trim().min(1).max(120),
    description: z.string().trim().max(1000).default(''),
    imageUrl: z.union([z.literal(''), z.url().max(2000)]).default(''),
    salaryMin: ZSalary.default(null),
    salaryMax: ZSalary.default(null),
    jdFileKey: z.string().max(500).default(''),
    jdFileName: z.string().trim().max(255).default(''),
    skills: z.array(ZJobRoleSkillInput).max(SKILL_MAX_PER_ROLE).default([])
  })
  .refine(isSalaryRangeOrdered, SALARY_RANGE_ISSUE);
export type TJobRoleCreate = z.infer<typeof ZJobRoleCreate>;

export const ZJobRoleUpdate = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    description: z.string().trim().max(1000).optional(),
    imageUrl: z.union([z.literal(''), z.url().max(2000)]).optional(),
    salaryMin: ZSalary.optional(),
    salaryMax: ZSalary.optional(),
    jdFileKey: z.string().max(500).optional(),
    jdFileName: z.string().trim().max(255).optional(),
    skills: z.array(ZJobRoleSkillInput).max(SKILL_MAX_PER_ROLE).optional()
  })
  .refine(isSalaryRangeOrdered, SALARY_RANGE_ISSUE);
export type TJobRoleUpdate = z.infer<typeof ZJobRoleUpdate>;

export const ZJobRoleEmployeesUpdate = z.object({
  add: z.array(z.uuid()).max(2000).default([]),
  remove: z.array(z.uuid()).max(2000).default([])
});
export type TJobRoleEmployeesUpdate = z.infer<typeof ZJobRoleEmployeesUpdate>;

/** The job role a person sets as their own target; null clears it. */
export const ZMyJobRoleUpdate = z.object({
  jobRoleId: z.uuid().nullable()
});
export type TMyJobRoleUpdate = z.infer<typeof ZMyJobRoleUpdate>;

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
