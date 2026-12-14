import * as z from 'zod';

import { ZSkillLevel } from '../skills';

export const ONBOARDING_PATH_STATUSES = ['DRAFT', 'ACTIVE', 'ARCHIVED'] as const;
export type TOnboardingPathStatus = (typeof ONBOARDING_PATH_STATUSES)[number];

export const ONBOARDING_PATH_KINDS = ['ONBOARDING', 'DEVELOPMENT'] as const;
export type TOnboardingPathKind = (typeof ONBOARDING_PATH_KINDS)[number];

export const ONBOARDING_PATH_STAGE_KINDS = ['CULTURE', 'INDUSTRY', 'PROJECT', 'STEP'] as const;
export type TOnboardingPathStageKind = (typeof ONBOARDING_PATH_STAGE_KINDS)[number];

/** Stages a new path of each kind starts with, in order. */
export const ONBOARDING_PATH_DEFAULT_STAGE_KINDS: Record<TOnboardingPathKind, readonly TOnboardingPathStageKind[]> = {
  ONBOARDING: ['CULTURE', 'INDUSTRY', 'PROJECT'],
  DEVELOPMENT: ['STEP']
};

export const ONBOARDING_PATH_MEMBER_SOURCES = ['ASSIGNED', 'SELF'] as const;
export type TOnboardingPathMemberSource = (typeof ONBOARDING_PATH_MEMBER_SOURCES)[number];

export const ONBOARDING_PATH_ITEM_KINDS = ['COURSE', 'SKILL'] as const;
export type TOnboardingPathItemKind = (typeof ONBOARDING_PATH_ITEM_KINDS)[number];

export const ONBOARDING_PATH_MAX_STAGES = 12;
export const ONBOARDING_PATH_MAX_ITEMS = 60;
export const ONBOARDING_PATH_MAX_MEMBERS_PER_CHANGE = 500;

export const ZOnboardingPathAnalyticsQuery = z.object({
  departmentId: z.union([z.uuid(), z.literal('none')]).optional()
});
export type TOnboardingPathAnalyticsQuery = z.infer<typeof ZOnboardingPathAnalyticsQuery>;

export const ZOnboardingPathParam = z.object({
  pathId: z.uuid()
});
export type TOnboardingPathParam = z.infer<typeof ZOnboardingPathParam>;

const ZOnboardingPathTitle = z.string().trim().min(1).max(200);
const ZOnboardingPathDescription = z.string().trim().max(2000);
const ZOnboardingPathTargetDays = z.number().int().min(1).max(365).nullable();

export const ZOnboardingPathCreate = z.object({
  title: ZOnboardingPathTitle,
  description: ZOnboardingPathDescription.default(''),
  jobRoleId: z.uuid().nullable().default(null),
  targetDays: ZOnboardingPathTargetDays.default(null),
  status: z.enum(ONBOARDING_PATH_STATUSES).default('DRAFT'),
  kind: z.enum(ONBOARDING_PATH_KINDS).default('ONBOARDING'),
  isOpen: z.boolean().default(false)
});
export type TOnboardingPathCreate = z.infer<typeof ZOnboardingPathCreate>;

export const ZOnboardingPathUpdate = z.object({
  title: ZOnboardingPathTitle.optional(),
  description: ZOnboardingPathDescription.optional(),
  jobRoleId: z.uuid().nullable().optional(),
  targetDays: ZOnboardingPathTargetDays.optional(),
  status: z.enum(ONBOARDING_PATH_STATUSES).optional(),
  kind: z.enum(ONBOARDING_PATH_KINDS).optional(),
  isOpen: z.boolean().optional()
});
export type TOnboardingPathUpdate = z.infer<typeof ZOnboardingPathUpdate>;

const ZOnboardingPathCourseItem = z.object({
  id: z.uuid().optional(),
  kind: z.literal('COURSE'),
  courseId: z.uuid(),
  isRequired: z.boolean().default(true)
});

const ZOnboardingPathSkillItem = z.object({
  id: z.uuid().optional(),
  kind: z.literal('SKILL'),
  skillId: z.uuid(),
  targetLevel: ZSkillLevel,
  isRequired: z.boolean().default(true)
});

export const ZOnboardingPathItemInput = z.discriminatedUnion('kind', [
  ZOnboardingPathCourseItem,
  ZOnboardingPathSkillItem
]);
export type TOnboardingPathItemInput = z.infer<typeof ZOnboardingPathItemInput>;

export const ZOnboardingPathStageInput = z.object({
  id: z.uuid().optional(),
  kind: z.enum(ONBOARDING_PATH_STAGE_KINDS),
  title: z.string().trim().max(200).default(''),
  description: z.string().trim().max(2000).default(''),
  items: z.array(ZOnboardingPathItemInput).max(ONBOARDING_PATH_MAX_ITEMS).default([])
});
export type TOnboardingPathStageInput = z.infer<typeof ZOnboardingPathStageInput>;

function hasDuplicates(values: string[]): boolean {
  return new Set(values).size !== values.length;
}

/** The whole stage and item tree of a path; array order is display order, rows missing from it are deleted. */
export const ZOnboardingPathStructure = z
  .object({
    stages: z.array(ZOnboardingPathStageInput).max(ONBOARDING_PATH_MAX_STAGES)
  })
  .superRefine((structure, context) => {
    const items = structure.stages.flatMap((stage) => stage.items);
    if (items.length > ONBOARDING_PATH_MAX_ITEMS) {
      context.addIssue({ code: 'custom', message: 'onboarding_paths.errors.too_many_items', path: ['stages'] });
    }

    const courseIds = items.flatMap((item) => (item.kind === 'COURSE' ? [item.courseId] : []));
    const skillIds = items.flatMap((item) => (item.kind === 'SKILL' ? [item.skillId] : []));
    if (hasDuplicates(courseIds) || hasDuplicates(skillIds)) {
      context.addIssue({ code: 'custom', message: 'onboarding_paths.errors.duplicate_item', path: ['stages'] });
    }

    const stageIds = structure.stages.flatMap((stage) => (stage.id ? [stage.id] : []));
    const itemIds = items.flatMap((item) => (item.id ? [item.id] : []));
    if (hasDuplicates(stageIds) || hasDuplicates(itemIds)) {
      context.addIssue({ code: 'custom', message: 'onboarding_paths.errors.duplicate_id', path: ['stages'] });
    }
  });
export type TOnboardingPathStructure = z.infer<typeof ZOnboardingPathStructure>;

/**
 * Adds and removes employees on a path. `dueDate` (a calendar day) is written for every added employee, including
 * ones already on the path; leaving it out keeps their current due date.
 */
export const ZOnboardingPathMembersUpdate = z.object({
  add: z.array(z.uuid()).max(ONBOARDING_PATH_MAX_MEMBERS_PER_CHANGE).default([]),
  remove: z.array(z.uuid()).max(ONBOARDING_PATH_MAX_MEMBERS_PER_CHANGE).default([]),
  dueDate: z.iso.date().nullable().optional()
});
export type TOnboardingPathMembersUpdate = z.infer<typeof ZOnboardingPathMembersUpdate>;
