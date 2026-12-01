import * as z from 'zod';

import { LEARNING_LEADERBOARD_PERIODS } from '../../functions/learning-leaderboard';

export const LEADERBOARD_MAX_LIMIT = 50;

export const ZDepartmentLeaderboardQuery = z.object({
  period: z.enum(LEARNING_LEADERBOARD_PERIODS).default('week')
});
export type TDepartmentLeaderboardQuery = z.infer<typeof ZDepartmentLeaderboardQuery>;

export const ZLeaderboardQuery = ZDepartmentLeaderboardQuery.extend({
  limit: z.coerce.number().int().min(1).max(LEADERBOARD_MAX_LIMIT).default(10),
  departmentId: z.uuid().optional()
});
export type TLeaderboardQuery = z.infer<typeof ZLeaderboardQuery>;
