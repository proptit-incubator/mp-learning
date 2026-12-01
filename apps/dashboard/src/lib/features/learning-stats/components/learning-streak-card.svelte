<script lang="ts">
  import FlameIcon from '@lucide/svelte/icons/flame';
  import { t } from '$lib/utils/functions/translations';

  import type { LearningActivity } from '../utils/types';

  interface Props {
    streak: LearningActivity['streak'];
  }

  let { streak }: Props = $props();

  const hintKey = $derived.by(() => {
    if (streak.isActiveToday) return 'learning_stats.streak.done_today';

    return streak.current > 0 ? 'learning_stats.streak.keep_today' : 'learning_stats.streak.start_today';
  });
</script>

<div
  class="streak-card ui:bg-card ui:shadow-card flex items-center gap-4 rounded-xl border p-4 md:p-5"
  data-active={streak.isActiveToday}
>
  <span class="flame grid size-14 shrink-0 place-items-center rounded-2xl" aria-hidden="true">
    <FlameIcon class="size-7" strokeWidth={2} />
  </span>
  <div class="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
    <div class="min-w-0">
      <p class="ui:text-muted-foreground text-xs font-medium">{$t('learning_stats.streak.label')}</p>
      <p class="flex items-baseline gap-1.5">
        <span class="text-3xl leading-tight font-semibold tracking-tight tabular-nums">{streak.current}</span>
        <span class="text-sm font-medium">{$t('learning_stats.streak.days_in_a_row')}</span>
      </p>
      <p class="ui:text-muted-foreground text-xs">
        {$t('learning_stats.streak.longest', { count: streak.longest })}
      </p>
    </div>
    <div class="min-w-0 sm:max-w-xs sm:text-right">
      <p class="hint text-xs leading-relaxed font-medium">{$t(hintKey)}</p>
      <p class="ui:text-muted-foreground text-[11px]">{$t('learning_stats.streak.weekend_note')}</p>
    </div>
  </div>
</div>

<style>
  .flame {
    background: var(--muted);
    color: var(--muted-foreground);
  }
  .hint {
    color: var(--muted-foreground);
  }
  .streak-card[data-active='true'] .flame {
    background: radial-gradient(circle at 50% 65%, #fed7aa 0%, #fb923c 55%, #ea580c 100%);
    color: #fff7ed;
    animation: flame-glow 2.4s ease-in-out infinite;
  }
  .streak-card[data-active='false'] .hint {
    color: #c2410c;
  }
  :global(.dark) .streak-card[data-active='false'] .hint {
    color: #fdba74;
  }
  @keyframes flame-glow {
    0%,
    100% {
      box-shadow: 0 0 0 0 rgb(249 115 22 / 0.35);
    }
    50% {
      box-shadow: 0 0 18px 4px rgb(249 115 22 / 0.35);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .streak-card[data-active='true'] .flame {
      animation: none;
      box-shadow: 0 0 12px 2px rgb(249 115 22 / 0.3);
    }
  }
</style>
