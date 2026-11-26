import * as z from 'zod';

const linkPatterns = [
  /\b[a-z][a-z\d+.-]*:\/\//i,
  /\b(?:https?|ftp|mailto|tel|sms|file|data|javascript|vbscript):/i,
  /(?:[\p{L}\p{N}-]+\.)+(?:[\p{L}]{2,}|xn--[a-z\d-]+)(?![\p{L}\p{N}-])/iu,
  /\b(?:\d{1,3}\.){3}\d{1,3}\b|\bwww\.|\/\/localhost\b|\]\s*\(/i
];

function plainText(max: number, min = 1) {
  return z
    .string()
    .trim()
    .min(min)
    .max(max)
    .refine((value) => !/[<>\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value))
    .refine((value) => value.replace(/\p{Cf}/gu, '').trim().length >= min)
    .refine((value) => !linkPatterns.some((pattern) => pattern.test(value)));
}

export const ZCourseQuickReferenceParam = z.object({ courseId: z.uuid() });

export const ZQuickReferenceLibraryQuery = z.object({ saved: z.enum(['true', 'false']).optional() });
export const ZQuickReferenceFavorite = z.strictObject({ saved: z.boolean() });

export const ZQuickReferenceReviewQuery = z.object({
  filter: z.enum(['work', 'overdue', 'unscheduled', 'all']).default('work'),
  page: z.string().regex(/^[1-9]\d{0,5}$/).default('1').transform(Number)
});

export type TQuickReferenceReviewQuery = z.infer<typeof ZQuickReferenceReviewQuery>;

export const ZCourseQuickReference = z.strictObject({
  title: plainText(100),
  context: plainText(240, 0).optional(),
  steps: z.array(plainText(250)).min(1).max(8)
});

export const ZCourseQuickReferenceAction = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('save'), card: ZCourseQuickReference, reviewDueDate: z.iso.date().nullable().optional() }),
  z.strictObject({ action: z.literal('publish'), card: ZCourseQuickReference, reviewDueDate: z.iso.date().nullable().optional() }),
  z.strictObject({
    action: z.literal('review'),
    expectedRevision: z.uuid().nullable(),
    reviewDueDate: z.iso.date().nullable()
  }),
  z.strictObject({ action: z.literal('unpublish') })
]);

export type TCourseQuickReference = z.infer<typeof ZCourseQuickReference>;
export type TCourseQuickReferenceAction = z.infer<typeof ZCourseQuickReferenceAction>;
