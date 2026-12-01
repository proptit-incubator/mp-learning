import { learningStatsApi } from '$features/learning-stats/api/learning-stats.svelte';
import type { DepartmentLeaderboard, Leaderboard, LeaderboardPeriod } from '$features/learning-stats/utils/types';

const OFFICE_LEADERBOARD_LIMIT = 20;
const OFFICE_LEADERBOARD_TOP = 5;

/** Which ranking the leaderboard panel shows: people, or departments. */
export type OfficeLeaderboardView = 'people' | 'departments';

/**
 * The leaderboard as the office shows it. The panel switches the shared rankings between periods, while the honour
 * corner and the weekly card always show this week, so the week's rankings are kept apart.
 */
export class OfficeLeaderboard {
  weekly = $state<Leaderboard | null>(null);
  hasWeeklyFailed = $state(false);
  weeklyDepartments = $state<DepartmentLeaderboard | null>(null);
  hasWeeklyDepartmentsFailed = $state(false);
  private loadedOrganizationId = '';

  top = $derived(this.weekly?.entries.slice(0, OFFICE_LEADERBOARD_TOP) ?? []);
  topDepartments = $derived(this.weeklyDepartments?.entries.slice(0, OFFICE_LEADERBOARD_TOP) ?? []);

  /** Loads this week's rankings once per organization; call from an effect that waits for the organization id. */
  loadWeekly(organizationId: string) {
    if (!organizationId || organizationId === this.loadedOrganizationId) return;

    this.loadedOrganizationId = organizationId;
    void this.load('people', 'week');
    void this.load('departments', 'week');
  }

  /** Loads a ranking of a period into the shared one, keeping it as the weekly one when it is the week. */
  async load(view: OfficeLeaderboardView, period: LeaderboardPeriod) {
    if (view === 'departments') {
      const departments = await learningStatsApi.loadDepartmentLeaderboard(period);
      if (period !== 'week') return;

      if (departments) this.weeklyDepartments = departments;
      this.hasWeeklyDepartmentsFailed = !departments && learningStatsApi.departmentLeaderboardFailed;

      return;
    }

    const leaderboard = await learningStatsApi.loadLeaderboard(period, OFFICE_LEADERBOARD_LIMIT);
    if (period !== 'week') return;

    if (leaderboard) this.weekly = leaderboard;
    this.hasWeeklyFailed = !leaderboard && learningStatsApi.leaderboardFailed;
  }
}
