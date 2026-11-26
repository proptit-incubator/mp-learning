import * as z from 'zod';

export const ZLiveTrainingRsvpParam = z.strictObject({ courseId: z.uuid(), lessonId: z.uuid() });
export const ZLiveTrainingRsvpResponse = z.enum(['attending', 'unable', 'waiting']);
export const ZLiveTrainingRsvpUpdate = z.strictObject({
  startsAt: z.iso.datetime({ precision: 6 }),
  revision: z.uuid(),
  response: ZLiveTrainingRsvpResponse.nullable()
});

export const ZLiveTrainingRsvpRosterQuery = z.strictObject({
  ...ZLiveTrainingRsvpParam.shape,
  startsAt: z.iso.datetime({ precision: 3 }),
  revision: z.uuid()
});

export type TLiveTrainingRsvpResponse = z.infer<typeof ZLiveTrainingRsvpResponse>;
export type TLiveTrainingRsvpUpdate = z.infer<typeof ZLiveTrainingRsvpUpdate>;
export type TLiveTrainingRsvpRosterQuery = z.infer<typeof ZLiveTrainingRsvpRosterQuery>;
