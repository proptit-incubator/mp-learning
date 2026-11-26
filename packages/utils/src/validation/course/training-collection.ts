import * as z from 'zod';

export const TRAINING_COLLECTION_LIMIT = 30;
export const TRAINING_COLLECTION_COURSE_LIMIT = 12;
export const TRAINING_COLLECTION_PICKER_PAGE_SIZE = 30;

export const ZTrainingCollection = z.strictObject({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500),
  courseIds: z
    .array(z.uuid().toLowerCase())
    .min(1)
    .max(TRAINING_COLLECTION_COURSE_LIMIT)
    .refine((ids) => new Set(ids).size === ids.length)
});

export const ZTrainingCollectionParam = z.object({ collectionId: z.uuid().toLowerCase() });
export const ZTrainingCollectionSaved = z.strictObject({ saved: z.boolean() });
const revision = z.number().int().positive();

export const ZTrainingCollectionUpdate = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('save'), revision, collection: ZTrainingCollection }),
  z.strictObject({ action: z.literal('publish'), revision, collection: ZTrainingCollection }),
  z.strictObject({ action: z.literal('unpublish'), revision })
]);

export const ZTrainingCollectionPicker = z.object({
  search: z.string().trim().max(200).optional(),
  page: z.string().transform(Number).pipe(z.number().int().min(1).max(1000)).optional()
});

export type TTrainingCollection = z.infer<typeof ZTrainingCollection>;
export type TTrainingCollectionUpdate = z.infer<typeof ZTrainingCollectionUpdate>;
