import * as z from 'zod';

export const JOB_POSTING_STATUSES = ['DRAFT', 'OPEN', 'CLOSED'] as const;
export type TJobPostingStatus = (typeof JOB_POSTING_STATUSES)[number];

export const JOB_EMPLOYMENT_TYPES = ['FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERNSHIP'] as const;
export type TJobEmploymentType = (typeof JOB_EMPLOYMENT_TYPES)[number];

export const JOB_APPLICATION_STATUSES = ['SUBMITTED', 'REVIEWING', 'ACCEPTED', 'REJECTED', 'WITHDRAWN'] as const;
export type TJobApplicationStatus = (typeof JOB_APPLICATION_STATUSES)[number];

/** Statuses a reviewer may move an application to. */
export const JOB_APPLICATION_REVIEW_STATUSES = ['REVIEWING', 'ACCEPTED', 'REJECTED'] as const;
export type TJobApplicationReviewStatus = (typeof JOB_APPLICATION_REVIEW_STATUSES)[number];

export const JOB_POSTING_DESCRIPTION_MAX = 20_000;
export const JOB_APPLICATION_NOTE_MAX = 2000;

export const ZJobPostingParam = z.object({
  postingId: z.uuid()
});
export type TJobPostingParam = z.infer<typeof ZJobPostingParam>;

export const ZJobApplicationParam = z.object({
  postingId: z.uuid(),
  applicationId: z.uuid()
});
export type TJobApplicationParam = z.infer<typeof ZJobApplicationParam>;

const ZJobPostingFields = z.object({
  jobRoleId: z.uuid(),
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().max(JOB_POSTING_DESCRIPTION_MAX),
  department: z.string().trim().max(120),
  location: z.string().trim().max(120),
  employmentType: z.enum(JOB_EMPLOYMENT_TYPES),
  openings: z.number().int().min(1).max(999),
  closesAt: z.iso.date().nullable(),
  status: z.enum(JOB_POSTING_STATUSES)
});

export const ZJobPostingCreate = ZJobPostingFields.extend({
  description: ZJobPostingFields.shape.description.default(''),
  department: ZJobPostingFields.shape.department.default(''),
  location: ZJobPostingFields.shape.location.default(''),
  employmentType: ZJobPostingFields.shape.employmentType.default('FULL_TIME'),
  openings: ZJobPostingFields.shape.openings.default(1),
  closesAt: ZJobPostingFields.shape.closesAt.default(null),
  status: ZJobPostingFields.shape.status.default('DRAFT')
});
export type TJobPostingCreate = z.infer<typeof ZJobPostingCreate>;

export const ZJobPostingUpdate = ZJobPostingFields.partial();
export type TJobPostingUpdate = z.infer<typeof ZJobPostingUpdate>;

export const ZJobPostingQuery = z.object({
  status: z.enum(JOB_POSTING_STATUSES).optional()
});
export type TJobPostingQuery = z.infer<typeof ZJobPostingQuery>;

export const ZJobApplicationCreate = z.object({
  note: z.string().trim().max(JOB_APPLICATION_NOTE_MAX).default('')
});
export type TJobApplicationCreate = z.infer<typeof ZJobApplicationCreate>;

export const ZJobApplicationStatusUpdate = z.object({
  status: z.enum(JOB_APPLICATION_REVIEW_STATUSES)
});
export type TJobApplicationStatusUpdate = z.infer<typeof ZJobApplicationStatusUpdate>;
