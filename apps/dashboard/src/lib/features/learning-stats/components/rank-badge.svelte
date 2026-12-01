<script lang="ts">
  import { t } from '$lib/utils/functions/translations';

  import { leaderboardMedal } from '../utils/leaderboard-utils';

  interface Props {
    rank: number;
  }

  let { rank }: Props = $props();
</script>

<span
  class="rank-badge grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold tabular-nums"
  data-medal={leaderboardMedal(rank)}
  aria-label={$t('learning_stats.leaderboard.rank', { rank })}>{rank}</span
>

<style>
  .rank-badge {
    background: var(--muted);
    color: var(--muted-foreground);
  }
  .rank-badge[data-medal='gold'] {
    background: linear-gradient(135deg, #fde68a, #f59e0b);
    color: #78350f;
  }
  .rank-badge[data-medal='silver'] {
    background: linear-gradient(135deg, #f1f5f9, #94a3b8);
    color: #1e293b;
  }
  .rank-badge[data-medal='bronze'] {
    background: linear-gradient(135deg, #fed7aa, #c2410c);
    color: #431407;
  }
</style>
