<script lang="ts">
  import type { Snippet } from 'svelte';
  import CrownIcon from '@lucide/svelte/icons/crown';
  import MedalIcon from '@lucide/svelte/icons/medal';
  import { t } from '$lib/utils/functions/translations';

  import { leaderboardMedal } from '../utils/leaderboard-utils';

  interface Props {
    rank: number;
    isHighlighted: boolean;
    children: Snippet;
  }

  let { rank, isHighlighted, children }: Props = $props();
</script>

<li
  class="podium-place flex flex-col items-center gap-2 rounded-2xl border p-4 text-center"
  data-medal={leaderboardMedal(rank)}
  data-highlighted={isHighlighted}
  aria-current={isHighlighted ? 'true' : undefined}
>
  <span class="podium-icon grid size-8 place-items-center rounded-full" aria-hidden="true">
    {#if rank === 1}<CrownIcon class="size-4" />{:else}<MedalIcon class="size-4" />{/if}
  </span>
  {@render children()}
  <span class="podium-rank rounded-full px-2.5 py-0.5 text-xs font-semibold"
    >{$t('learning_stats.leaderboard.rank', { rank })}</span
  >
</li>

<style>
  .podium-place {
    background: var(--card);
  }
  .podium-place[data-medal='gold'] {
    background: linear-gradient(180deg, rgb(251 191 36 / 0.18), transparent 70%), var(--card);
    border-color: rgb(245 158 11 / 0.45);
  }
  .podium-place[data-medal='silver'] {
    background: linear-gradient(180deg, rgb(148 163 184 / 0.2), transparent 70%), var(--card);
    border-color: rgb(148 163 184 / 0.5);
  }
  .podium-place[data-medal='bronze'] {
    background: linear-gradient(180deg, rgb(234 88 12 / 0.14), transparent 70%), var(--card);
    border-color: rgb(234 88 12 / 0.35);
  }
  .podium-place[data-highlighted='true'] {
    box-shadow: 0 0 0 2px var(--primary);
  }
  .podium-icon,
  .podium-rank {
    background: var(--muted);
    color: var(--muted-foreground);
  }
  [data-medal='gold'] :is(.podium-icon, .podium-rank) {
    background: linear-gradient(135deg, #fde68a, #f59e0b);
    color: #78350f;
  }
  [data-medal='silver'] :is(.podium-icon, .podium-rank) {
    background: linear-gradient(135deg, #f1f5f9, #94a3b8);
    color: #1e293b;
  }
  [data-medal='bronze'] :is(.podium-icon, .podium-rank) {
    background: linear-gradient(135deg, #fed7aa, #c2410c);
    color: #431407;
  }
  @media (min-width: 640px) {
    .podium-place[data-medal='gold'] {
      order: 2;
      padding-block: 1.75rem;
    }
    .podium-place[data-medal='silver'] {
      order: 1;
      padding-top: 1.25rem;
    }
    .podium-place[data-medal='bronze'] {
      order: 3;
    }
  }
</style>
