import * as z from 'zod';

import { EMPLOYEE_STATUSES } from '../organization/employees';

export {
  ZOnboardingPathCreate as ZPublicApiCreateLearningPath,
  ZOnboardingPathUpdate as ZPublicApiUpdateLearningPath,
  ZOnboardingPathStructure as ZPublicApiLearningPathStructure,
  ZOnboardingPathMembersUpdate as ZPublicApiLearningPathMembersUpdate
} from '../onboarding-path';

export const ZPublicApiLearningPathParam = z.object({
  pathId: z.uuid()
});
export type TPublicApiLearningPathParam = z.infer<typeof ZPublicApiLearningPathParam>;

export const ZPublicApiLearningPathResponse = z
  .object({
    id: z.string(),
    title: z.string(),
    description: z.string().nullable(),
    status: z.string(),
    kind: z.string(),
    isOpen: z.boolean(),
    targetDays: z.number().nullable(),
    jobRoleId: z.string().nullable()
  })
  .loose();

export const ZPublicApiLearningPathDetailResponse = ZPublicApiLearningPathResponse.extend({
  stages: z.array(
    z.object({
      id: z.string(),
      kind: z.string(),
      title: z.string(),
      description: z.string(),
      items: z.array(
        z
          .object({
            id: z.string(),
            kind: z.enum(['COURSE', 'SKILL']),
            isRequired: z.boolean(),
            targetLevel: z.number().nullable(),
            isAvailable: z.boolean()
          })
          .loose()
      )
    })
  )
});

export const ZPublicApiLearningPathMemberResponse = z
  .object({
    employeeId: z.string(),
    fullname: z.string().nullable(),
    dueDate: z.string().nullable(),
    isOverdue: z.boolean()
  })
  .loose();

export const ZPublicApiEmployeesQuery = z.object({
  search: z.string().trim().max(150).default('').describe('Matches name, employee code or email.'),
  department: z.string().max(150).default(''),
  status: z.enum(EMPLOYEE_STATUSES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25)
});
export type TPublicApiEmployeesQuery = z.infer<typeof ZPublicApiEmployeesQuery>;

export const ZPublicApiEmployeeResponse = z.object({
  id: z.string().describe('Employee id, as learning path members take it.'),
  fullname: z.string(),
  employeeCode: z.string().nullable(),
  email: z.string().nullable(),
  jobTitle: z.string().nullable(),
  department: z.string(),
  status: z.string()
});
export type TPublicApiEmployeeResponse = z.infer<typeof ZPublicApiEmployeeResponse>;

export { ZOfficeSettings as ZPublicApiOfficeSettings } from '../office';

export const ZPublicApiOfficeSettingsResponse = z.object({
  enabled: z.boolean(),
  enabledAt: z.string().nullable()
});
