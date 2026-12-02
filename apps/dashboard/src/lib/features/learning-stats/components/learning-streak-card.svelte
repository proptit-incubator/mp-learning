<script lang="ts">
  import { officeBusinessDay } from '@cio/utils/functions/office-rewards';
  import CheckIcon from '@lucide/svelte/icons/check';
  import { t } from '$lib/utils/functions/translations';

  import { buildLearningWeek, formatLearningDay } from '../utils/heatmap-utils';
  import type { LearningActivity, LearningWeekDay } from '../utils/types';

  interface Props {
    activity: LearningActivity;
  }

  let { activity }: Props = $props();

  const WEEKDAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
  const WEEKEND_FROM = 5;
  const gradientId = $props.id();

  const streak = $derived(activity.streak);
  const week = $derived(buildLearningWeek(activity.days, officeBusinessDay(new Date())));
  const flame = $derived(streak.isActiveToday ? 'lit' : streak.current > 0 ? 'warm' : 'cold');
  const hintKey = $derived.by(() => {
    if (streak.isActiveToday) return 'learning_stats.streak.done_today';

    return streak.current > 0 ? 'learning_stats.streak.keep_today' : 'learning_stats.streak.start_today';
  });

  function dayState(day: LearningWeekDay) {
    if (day.count > 0) return 'learned';
    if (day.isToday) return 'today';
    if (day.isFuture) return 'upcoming';

    return day.weekday >= WEEKEND_FROM ? 'rest' : 'open';
  }

  function dayLabel(day: LearningWeekDay) {
    const date = formatLearningDay(day.day);
    if (day.count > 0) return $t('learning_stats.streak.day_learned', { date });

    return $t(day.isFuture ? 'learning_stats.streak.day_upcoming' : 'learning_stats.streak.day_open', { date });
  }
</script>

<section class="streak-panel ui:bg-card ui:shadow-card @container rounded-xl border" data-flame={flame}>
  <div class="grid gap-5 p-4 md:p-5 @xl:grid-cols-[minmax(0,1fr)_auto] @xl:items-center @xl:gap-8">
    <div class="flex min-w-0 items-center gap-4">
      <svg class="flame h-16 w-12 shrink-0" viewBox="0 0 24 32" aria-hidden="true">
        <defs>
          <linearGradient id="{gradientId}-outer" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style="stop-color: var(--flame-top)" />
            <stop offset="1" style="stop-color: var(--flame-bottom)" />
          </linearGradient>
          <linearGradient id="{gradientId}-core" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style="stop-color: var(--core-top)" />
            <stop offset="1" style="stop-color: var(--core-bottom)" />
          </linearGradient>
        </defs>
        <path
          fill="url(#{gradientId}-outer)"
          d="M12 1.5C12.6 6.2 15.6 8.6 17.9 11.6C19.9 14.2 21 16.9 21 20.2C21 26.3 17 30.5 12 30.5C7 30.5 3 26.3 3 20.6C3 16.6 4.9 13.4 7.6 11.2C7.6 13.6 8.5 15.4 10.1 16.3C9.4 11.4 10 5.9 12 1.5Z"
        />
        <path
          class="flame-core"
          fill="url(#{gradientId}-core)"
          d="M12.6 14.5C13.3 18 16.6 19.9 16.6 24.4C16.6 27.7 14.6 30 12 30C9.4 30 7.4 27.9 7.4 25.3C7.4 23 8.5 21.5 10 20.3C10.1 21.8 10.7 22.9 11.6 23.3C11.1 20.2 11.4 17.1 12.6 14.5Z"
        />
      </svg>
      <div class="min-w-0">
        <p class="ui:text-muted-foreground text-xs font-medium">{$t('learning_stats.streak.label')}</p>
        <p class="mt-0.5 flex items-baseline gap-2">
          <span class="text-5xl leading-none font-bold tracking-tight tabular-nums">{streak.current}</span>
          <span class="text-sm font-medium">{$t('learning_stats.streak.days_in_a_row')}</span>
        </p>
        <p class="hint mt-2 text-[13px] leading-snug font-medium">{$t(hintKey)}</p>
      </div>
    </div>

    <div class="min-w-0">
      <ol class="flex gap-1.5" aria-label={$t('learning_stats.streak.this_week')}>
        {#each week as day (day.day)}
          <li class="flex w-8 flex-col items-center gap-1.5" data-state={dayState(day)} data-today={day.isToday}>
            <span class="day-name text-[10px] leading-none font-medium" aria-hidden="true"
              >{$t(`learning_stats.streak.weekdays.${WEEKDAY_KEYS[day.weekday]}`)}</span
            >
            <span class="day-dot grid size-8 place-items-center rounded-full" aria-hidden="true">
              {#if day.count > 0}<CheckIcon class="custom size-4" strokeWidth={3} />{/if}
            </span>
            <span class="sr-only">{dayLabel(day)}</span>
          </li>
        {/each}
      </ol>
      <p class="ui:text-muted-foreground mt-2.5 text-[11px]">{$t('learning_stats.streak.weekend_note')}</p>
    </div>
  </div>

  <dl class="grid grid-cols-3 divide-x border-t">
    <div class="min-w-0 px-3 py-3 @md:px-5">
      <dt class="ui:text-muted-foreground text-xs leading-snug">{$t('learning_stats.streak.longest_label')}</dt>
      <dd class="mt-0.5 flex items-baseline gap-1">
        <span class="text-lg leading-tight font-semibold tabular-nums">{streak.longest.toLocaleString()}</span>
        <span class="text-xs">{$t('learning_stats.stats.days_unit')}</span>
      </dd>
    </div>
    <div class="min-w-0 px-3 py-3 @md:px-5">
      <dt class="ui:text-muted-foreground text-xs leading-snug">{$t('learning_stats.stats.active_days')}</dt>
      <dd class="mt-0.5 flex items-baseline gap-1">
        <span class="text-lg leading-tight font-semibold tabular-nums">{activity.activeDays.toLocaleString()}</span>
        <span class="text-xs">{$t('learning_stats.stats.days_unit')}</span>
      </dd>
    </div>
    <div class="min-w-0 px-3 py-3 @md:px-5">
      <dt class="ui:text-muted-foreground text-xs leading-snug">{$t('learning_stats.stats.days_joined')}</dt>
      <dd class="mt-0.5 flex flex-wrap items-baseline gap-x-1">
        <span class="text-lg leading-tight font-semibold tabular-nums">{activity.daysSinceJoined.toLocaleString()}</span
        >
        <span class="text-xs">{$t('learning_stats.stats.days_unit')}</span>
        {#if activity.joinedAt}<span class="ui:text-muted-foreground w-full text-[11px]"
            >{$t('learning_stats.stats.joined_on', { date: formatLearningDay(activity.joinedAt) })}</span
          >{/if}
      </dd>
    </div>
  </dl>
</section>

<style>
  .streak-panel {
    --flame-top: #fb923c;
    --flame-bottom: #ea580c;
    --core-top: #fde68a;
    --core-bottom: #fbbf24;
    --streak: #f97316;
  }
  .streak-panel[data-flame='lit'] {
    background:
      radial-gradient(70% 120% at 0% 0%, color-mix(in oklab, var(--streak) 11%, transparent), transparent 70%),
      var(--card);
  }
  .streak-panel[data-flame='warm'] .flame {
    opacity: 0.55;
  }
  .streak-panel[data-flame='cold'] {
    --flame-top: color-mix(in oklab, var(--muted-foreground) 35%, var(--card));
    --flame-bottom: color-mix(in oklab, var(--muted-foreground) 50%, var(--card));
    --core-top: var(--muted);
    --core-bottom: color-mix(in oklab, var(--muted-foreground) 18%, var(--card));
  }

  .flame {
    filter: drop-shadow(0 6px 10px color-mix(in oklab, var(--flame-bottom) 35%, transparent));
  }
  .streak-panel[data-flame='cold'] .flame {
    filter: none;
  }

  .hint {
    color: var(--muted-foreground);
  }
  .streak-panel:not([data-flame='lit']) .hint {
    color: #c2410c;
  }
  :global(.dark) .streak-panel:not([data-flame='lit']) .hint {
    color: #fdba74;
  }

  .day-name {
    color: var(--muted-foreground);
  }
  [data-today='true'] .day-name {
    color: var(--foreground);
    font-weight: 700;
  }
  .day-dot {
    background: var(--muted);
    color: #fff;
  }
  [data-state='learned'] .day-dot {
    background: linear-gradient(180deg, var(--flame-top), var(--flame-bottom));
    box-shadow: 0 3px 8px -3px color-mix(in oklab, var(--streak) 70%, transparent);
  }
  [data-state='learned'][data-today='true'] .day-dot {
    box-shadow:
      0 0 0 2px var(--card),
      0 0 0 4px color-mix(in oklab, var(--streak) 45%, transparent);
  }
  [data-state='today'] .day-dot {
    background: transparent;
    border: 2px dashed var(--streak);
  }
  [data-state='rest'] .day-dot,
  [data-state='upcoming'] .day-dot {
    background: transparent;
    border: 1.5px solid var(--border);
  }
  [data-state='rest'] .day-dot {
    border-style: dashed;
  }

  @media (prefers-reduced-motion: no-preference) {
    .streak-panel[data-flame='lit'] .flame-core {
      transform-box: fill-box;
      transform-origin: 50% 100%;
      animation: flame-flicker 1.8s cubic-bezier(0.45, 0, 0.55, 1) infinite alternate;
    }
  }

  @keyframes flame-flicker {
    from {
      transform: scale(1, 1);
    }
    to {
      transform: scale(1.06, 0.9);
    }
  }
</style>
