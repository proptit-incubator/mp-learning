import { BaseApiWithErrors, classroomio } from '$lib/utils/services/api';

import type {
  DepartmentLeaderboard,
  GetDepartmentLeaderboardRequest,
  GetLearningActivityRequest,
  GetLeaderboardRequest,
  Leaderboard,
  LeaderboardPeriod,
  LearningActivity
} from '../utils/types';

class LearningStatsApi extends BaseApiWithErrors {
  activity = $state<LearningActivity | null>(null);
  isLoadingActivity = $state(false);
  activityFailed = $state(false);
  leaderboard = $state<Leaderboard | null>(null);
  isLoadingLeaderboard = $state(false);
  leaderboardFailed = $state(false);
  departmentLeaderboard = $state<DepartmentLeaderboard | null>(null);
  isLoadingDepartmentLeaderboard = $state(false);
  departmentLeaderboardFailed = $state(false);
  private leaderboardRequestKey = '';
  private departmentRequestPeriod: LeaderboardPeriod | null = null;

  async loadActivity() {
    this.isLoadingActivity = true;
    this.activityFailed = false;
    await this.execute<GetLearningActivityRequest>({
      requestFn: () => classroomio.learning.activity.$get(),
      logContext: 'loading learning activity',
      onSuccess: (response) => {
        this.activity = response.data;
      },
      onError: () => {
        this.activityFailed = true;
      }
    });
    this.isLoadingActivity = false;
  }

  /**
   * Loads the ranking of the period, within one department when `departmentId` is given, into `leaderboard` and
   * returns it; a reply to an outdated request is dropped.
   */
  async loadLeaderboard(
    period: LeaderboardPeriod,
    limit: number,
    departmentId: string | null = null
  ): Promise<Leaderboard | null> {
    const requestKey = `${period}:${limit}:${departmentId ?? ''}`;
    const query = departmentId ? { period, limit: String(limit), departmentId } : { period, limit: String(limit) };
    this.leaderboardRequestKey = requestKey;
    this.isLoadingLeaderboard = true;
    this.leaderboardFailed = false;

    const response = await this.execute<GetLeaderboardRequest>({
      requestFn: () => classroomio.learning.leaderboard.$get({ query }),
      logContext: 'loading the learning leaderboard',
      onError: () => {
        if (this.leaderboardRequestKey === requestKey) this.leaderboardFailed = true;
      }
    });
    const data = response?.data ?? null;
    if (this.leaderboardRequestKey !== requestKey) return data;

    if (data) this.leaderboard = data;
    this.isLoadingLeaderboard = false;

    return data;
  }

  /** Loads the department ranking of the period into `departmentLeaderboard` and returns it. */
  async loadDepartmentLeaderboard(period: LeaderboardPeriod): Promise<DepartmentLeaderboard | null> {
    this.departmentRequestPeriod = period;
    this.isLoadingDepartmentLeaderboard = true;
    this.departmentLeaderboardFailed = false;

    const response = await this.execute<GetDepartmentLeaderboardRequest>({
      requestFn: () => classroomio.learning.leaderboard.departments.$get({ query: { period } }),
      logContext: 'loading the department leaderboard',
      onError: () => {
        if (this.departmentRequestPeriod === period) this.departmentLeaderboardFailed = true;
      }
    });
    const data = response?.data ?? null;
    if (this.departmentRequestPeriod !== period) return data;

    if (data) this.departmentLeaderboard = data;
    this.isLoadingDepartmentLeaderboard = false;

    return data;
  }
}

export const learningStatsApi = new LearningStatsApi();
