import * as z from 'zod';

import { OFFICE_KUDOS_EMOJIS } from '../../functions/office-feed';
import { OFFICE_ROTATIONS, OFFICE_ZONE_KEYS } from '../../functions/office-workspace';

export const OFFICE_VIEW_MODES = ['office', 'classic'] as const;
export type TOfficeViewMode = (typeof OFFICE_VIEW_MODES)[number];

export const OFFICE_MAX_PLACEMENTS = 60;

export const ZOfficeSettings = z.object({
  enabled: z.boolean()
});
export type TOfficeSettings = z.infer<typeof ZOfficeSettings>;

export const ZOfficePreferences = z.object({
  viewMode: z.enum(OFFICE_VIEW_MODES)
});
export type TOfficePreferences = z.infer<typeof ZOfficePreferences>;

export const ZOfficePurchase = z.object({
  itemKey: z.string().trim().min(1).max(64),
  idempotencyKey: z.uuid()
});
export type TOfficePurchase = z.infer<typeof ZOfficePurchase>;

export const ZOfficeReviewAnswer = z.object({
  itemKey: z.string().trim().min(3).max(80),
  optionIds: z.array(z.number().int().positive()).min(1).max(20)
});
export type TOfficeReviewAnswer = z.infer<typeof ZOfficeReviewAnswer>;

export const ZOfficeStreakFreezePurchase = z.object({ idempotencyKey: z.uuid() });
export type TOfficeStreakFreezePurchase = z.infer<typeof ZOfficeStreakFreezePurchase>;

export const ZOfficeKudos = z.object({
  itemKey: z.string().trim().min(3).max(80),
  emoji: z.enum(OFFICE_KUDOS_EMOJIS)
});
export type TOfficeKudos = z.infer<typeof ZOfficeKudos>;

export const ZOfficeFeedPreferences = z.object({ shareActivity: z.boolean() });
export type TOfficeFeedPreferences = z.infer<typeof ZOfficeFeedPreferences>;

export const ZOfficePlacement = z.object({
  inventoryId: z.uuid(),
  zone: z.enum(OFFICE_ZONE_KEYS),
  x: z.number().int().min(0).max(64),
  y: z.number().int().min(0).max(64),
  rotation: z.union(OFFICE_ROTATIONS.map((rotation) => z.literal(rotation))),
  variant: z.string().trim().min(1).max(32).nullable()
});
export type TOfficePlacement = z.infer<typeof ZOfficePlacement>;

export const ZOfficeLayoutUpdate = z.object({
  revision: z.number().int().min(0),
  templateKey: z.string().trim().min(1).max(64),
  placements: z.array(ZOfficePlacement).max(OFFICE_MAX_PLACEMENTS)
});
export type TOfficeLayoutUpdate = z.infer<typeof ZOfficeLayoutUpdate>;

export const ZOfficeHistoryQuery = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(30)
});
export type TOfficeHistoryQuery = z.infer<typeof ZOfficeHistoryQuery>;
