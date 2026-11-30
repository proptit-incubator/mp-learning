import * as z from 'zod';

import {
  CARO_SIZE,
  OFFICE_GAME_TABLES,
  OFFICE_LIVE_CHAT_MAX_LENGTH,
  OFFICE_LIVE_EMOTES,
  type OfficeGameState,
  type OfficeLiveEmote,
  type OfficeLivePlayer,
  type OfficeLivePosition
} from '../../functions/office-live';

const coordinate = z.number().finite().min(-10).max(60);

export const ZOfficeLiveClientMessage = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('move'),
    floor: z.number().int().min(0).max(63),
    x: coordinate,
    z: coordinate,
    heading: z.number().finite().min(-1000).max(1000),
    isSeated: z.boolean()
  }),
  z.object({ type: z.literal('chat'), text: z.string().trim().min(1).max(OFFICE_LIVE_CHAT_MAX_LENGTH) }),
  z.object({ type: z.literal('emote'), emote: z.enum(OFFICE_LIVE_EMOTES) }),
  z.object({ type: z.literal('game.sit'), table: z.enum(OFFICE_GAME_TABLES) }),
  z.object({ type: z.literal('game.leave'), table: z.enum(OFFICE_GAME_TABLES) }),
  z.object({ type: z.literal('game.rematch'), table: z.enum(OFFICE_GAME_TABLES) }),
  z.object({
    type: z.literal('game.move'),
    table: z.enum(OFFICE_GAME_TABLES),
    cell: z
      .number()
      .int()
      .min(0)
      .max(CARO_SIZE * CARO_SIZE - 1)
  })
]);
export type TOfficeLiveClientMessage = z.infer<typeof ZOfficeLiveClientMessage>;

/** What the server sends. It is produced by trusted code, so it is typed rather than validated. */
export type TOfficeLiveServerMessage =
  | { type: 'welcome'; you: string; players: OfficeLivePlayer[]; games: OfficeGameState[] }
  | { type: 'join'; player: OfficeLivePlayer }
  | { type: 'leave'; id: string }
  | { type: 'moves'; moves: ({ id: string } & OfficeLivePosition)[] }
  | { type: 'chat'; id: string; text: string; at: number }
  | { type: 'emote'; id: string; emote: OfficeLiveEmote; at: number }
  | { type: 'game'; game: OfficeGameState }
  | { type: 'refused'; reason: 'CHAT_TOO_FAST' | 'GAME_NOT_ALLOWED' };

export const ZOfficeLiveQuery = z.object({ organizationId: z.uuid() });
