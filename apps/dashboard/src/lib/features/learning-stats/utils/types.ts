import type { LearningLeaderboardPeriod } from '@cio/utils/functions/learning-leaderboard';

import { classroomio, type InferResponseType } from '$lib/utils/services/api';

export type GetLearningActivityRequest = typeof classroomio.learning.activity.$get;
export type GetLeaderboardRequest = typeof classroomio.learning.leaderboard.$get;
export type GetDepartmentLeaderboardRequest = typeof classroomio.learning.leaderboard.departments.$get;

type SuccessData<TRequest> = Extract<InferResponseType<TRequest>, { success: true }>['data'];

export type LearningActivity = SuccessData<GetLearningActivityRequest>;
export type LearningActivityDay = LearningActivity['days'][number];
export type Leaderboard = SuccessData<GetLeaderboardRequest>;
export type LeaderboardEntry = Leaderboard['entries'][number];
export type LeaderboardPeriod = LearningLeaderboardPeriod;
export type DepartmentLeaderboard = SuccessData<GetDepartmentLeaderboardRequest>;
export type DepartmentLeaderboardEntry = DepartmentLeaderboard['entries'][number];

export interface HeatmapCell {
  day: string;
  count: number;
  level: number;
  isFuture: boolean;
}

export interface LearningWeekDay {
  day: string;
  /** 0 for Monday through 6 for Sunday. */
  weekday: number;
  count: number;
  isToday: boolean;
  isFuture: boolean;
}

export interface HeatmapMonthLabel {
  weekIndex: number;
  month: number;
}

export interface HeatmapGrid {
  weeks: HeatmapCell[][];
  monthLabels: HeatmapMonthLabel[];
}
