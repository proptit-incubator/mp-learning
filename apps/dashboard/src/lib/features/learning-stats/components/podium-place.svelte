<script lang="ts">
  import type { Snippet } from 'svelte';
  import CrownIcon from '@lucide/svelte/icons/crown';
  import UserIcon from '@lucide/svelte/icons/user';
  import { t } from '$lib/utils/functions/translations';

  import { leaderboardMedal } from '../utils/leaderboard-utils';

  interface Props {
    rank: number;
    /** `null` renders an open spot: nobody holds this rank yet. */
    xp: number | null;
    /** Marks the viewer's own place; shown as a pill on the avatar. */
    badge?: string;
    /** Fills the round medal-ringed frame above the name. */
    media?: Snippet;
    children?: Snippet;
  }

  let { rank, xp, badge, media, children }: Props = $props();
</script>

<li
  class="podium-place flex min-w-0 flex-col items-center text-center"
  data-medal={leaderboardMedal(rank)}
  data-empty={xp === null}
  aria-current={badge ? 'true' : undefined}
>
  <div class="flex w-full min-w-0 flex-col items-center gap-2.5 px-0.5 pb-3">
    {#if rank === 1 && xp !== null}<CrownIcon
        class="custom -mb-1 size-6 fill-amber-300 text-amber-600 dark:fill-amber-400/40 dark:text-amber-300"
        aria-hidden="true"
      />{/if}
    <span class={['relative shrink-0', badge && 'mb-1.5']}>
      <span class="podium-avatar grid place-items-center overflow-hidden rounded-full" aria-hidden={xp === null}>
        {#if xp === null}<UserIcon class="custom size-5" />{:else}{@render media?.()}{/if}
      </span>
      {#if badge}
        <span
          class="ui:bg-primary ui:text-primary-foreground absolute -bottom-2 left-1/2 -translate-x-1/2 rounded-full px-1.5 py-px text-[10px] font-semibold whitespace-nowrap ring-2 ring-(--card)"
          >{badge}</span
        >
      {/if}
    </span>
    <div class="w-full min-w-0 space-y-0.5">
      {#if xp === null}
        <p class="ui:text-muted-foreground text-xs">{$t('learning_stats.leaderboard.podium_open')}</p>
      {:else}
        {@render children?.()}
      {/if}
    </div>
  </div>
  <div class="podium-step flex w-full flex-col items-center gap-1 rounded-t-xl pt-3">
    <span class="sr-only">{$t('learning_stats.leaderboard.rank', { rank })}</span>
    <span class="podium-numeral text-4xl leading-none font-bold tabular-nums sm:text-5xl" aria-hidden="true"
      >{rank}</span
    >
    {#if xp !== null}
      <span class="text-xs font-semibold tabular-nums sm:text-sm"
        >{$t('learning_stats.leaderboard.xp', { count: xp.toLocaleString() })}</span
      >
    {/if}
  </div>
</li>

<style>
  .podium-place {
    --medal: #a3b1c6;
    --medal-ink: #475569;
    --step-height: 4.75rem;
    --avatar-size: 3rem;
    order: 3;
  }
  .podium-place[data-medal='gold'] {
    --medal: #fbbf24;
    --medal-ink: #a16207;
    --step-height: 7rem;
    --avatar-size: 3.75rem;
    order: 2;
  }
  .podium-place[data-medal='silver'] {
    --step-height: 5.75rem;
    order: 1;
  }
  .podium-place[data-medal='bronze'] {
    --medal: #f0915a;
    --medal-ink: #9a3412;
  }
  :global(.dark) .podium-place {
    --medal-ink: #e2e8f0;
  }
  :global(.dark) .podium-place[data-medal='gold'] {
    --medal-ink: #fcd34d;
  }
  :global(.dark) .podium-place[data-medal='bronze'] {
    --medal-ink: #fdba74;
  }

  .podium-avatar {
    width: var(--avatar-size);
    height: var(--avatar-size);
    box-shadow:
      0 0 0 3px var(--card),
      0 0 0 5px var(--medal),
      0 8px 18px -8px color-mix(in oklab, var(--medal) 80%, transparent);
  }
  [data-empty='true'] .podium-avatar {
    border: 1.5px dashed var(--border);
    box-shadow: none;
    color: var(--muted-foreground);
  }

  .podium-step {
    min-height: var(--step-height);
    background: linear-gradient(
      180deg,
      color-mix(in oklab, var(--medal) 38%, var(--card)),
      color-mix(in oklab, var(--medal) 8%, var(--card))
    );
    box-shadow: inset 0 2px 0 var(--medal);
  }
  .podium-numeral {
    color: var(--medal-ink);
  }
  [data-empty='true'] .podium-step {
    background: color-mix(in oklab, var(--muted) 85%, var(--card));
    box-shadow: inset 0 1px 0 var(--border);
  }
  [data-empty='true'] .podium-numeral {
    color: color-mix(in oklab, var(--muted-foreground) 45%, var(--card));
  }

  @media (min-width: 640px) {
    .podium-place {
      --step-height: 6rem;
      --avatar-size: 4rem;
    }
    .podium-place[data-medal='gold'] {
      --step-height: 9.5rem;
      --avatar-size: 5rem;
    }
    .podium-place[data-medal='silver'] {
      --step-height: 7.5rem;
    }
  }

  @media (prefers-reduced-motion: no-preference) {
    .podium-step {
      animation: podium-rise 750ms cubic-bezier(0.16, 1, 0.3, 1) both;
    }
    [data-medal='silver'] .podium-step {
      animation-delay: 90ms;
    }
    [data-medal='gold'] .podium-step {
      animation-delay: 180ms;
    }
  }

  @keyframes podium-rise {
    from {
      clip-path: inset(60% 0 0 0);
    }
    to {
      clip-path: inset(0 0 0 0);
    }
  }
</style>
