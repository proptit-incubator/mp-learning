<script lang="ts">
  import BookOpenIcon from '@lucide/svelte/icons/book-open';
  import CheckIcon from '@lucide/svelte/icons/check';
  import BrainIcon from '@lucide/svelte/icons/brain';
  import FlameIcon from '@lucide/svelte/icons/flame';
  import HeadsetIcon from '@lucide/svelte/icons/headset';
  import ShieldCheckIcon from '@lucide/svelte/icons/shield-check';
  import { Button } from '@cio/ui/base/button';
  import * as Sheet from '@cio/ui/base/sheet';

  import { t } from '$lib/utils/functions/translations';

  import type { OfficeMission, OfficeReview, OfficeToday } from '../utils/types';
  import { missionHref } from '../utils/office-utils';
  import { officeApi } from '../api/office.svelte';

  interface Props {
    open: boolean;
    today: OfficeToday | null;
    onOpenChange: (open: boolean) => void;
    /** Called just before the person leaves for a mission, so the page can remember to bring them back. */
    onStart: (mission: OfficeMission | null) => void;
    showStreak?: boolean;
    /** Today's quick review, or null while it loads. */
    review?: OfficeReview | null;
    onReview?: () => void;
  }

  let { open, today, onOpenChange, onStart, showStreak = true, review = null, onReview }: Props = $props();

  const coinBalance = $derived(officeApi.overview?.profile.coinBalance ?? 0);
  const canBuyFreeze = $derived(
    Boolean(today) && today!.freezes.owned < today!.freezes.maxOwned && coinBalance >= today!.freezes.price
  );

  function shortDate(day: string): string {
    const [, month, date] = day.split('-');

    return `${date}/${month}`;
  }

  const reviewLeft = $derived(review ? review.items.filter((item) => !item.answer).length : 0);

  function onLeave() {
    onStart(null);
  }

  const doneCount = $derived(today?.missions.filter((mission) => mission.isDone).length ?? 0);
  const cue = $derived(!showStreak && today?.cue === 'STREAK_AT_RISK' ? 'START' : today?.cue);

  function titleOf(mission: OfficeMission): string {
    return mission.title || $t('office.today.kinds.free_practice_title');
  }

  function reasonOf(mission: OfficeMission): string {
    if (mission.kind === 'SKILL_PRACTICE' && mission.skillName) {
      return $t('office.today.reasons.skill_practice', { skill: mission.skillName });
    }

    return $t(`office.today.reasons.${mission.kind.toLowerCase()}`);
  }
</script>

<Sheet.Root {open} {onOpenChange}>
  <Sheet.Content side="right" class="flex w-full flex-col gap-0 p-0 sm:max-w-md" data-testid="office-today">
    <Sheet.Header class="ui:border-border border-b px-5 py-4">
      <Sheet.Title>{$t('office.today.title')}</Sheet.Title>
      <Sheet.Description>{$t('office.today.description')}</Sheet.Description>
    </Sheet.Header>

    {#if today}
      <div class="flex-1 space-y-5 overflow-y-auto px-5 py-4">
        <div class="flex items-start gap-3">
          <span
            class="flex size-10 flex-none items-center justify-center rounded-full bg-gradient-to-br from-[#1859f1] to-[#22c3e6] text-sm font-bold text-white"
            aria-hidden="true"
          >
            MP
          </span>
          <p
            class="ui:bg-muted ui:text-foreground rounded-2xl rounded-tl-sm px-3.5 py-2.5 text-sm"
            data-testid="office-today-cue"
            data-cue={cue}
          >
            {$t(`office.today.cues.${cue?.toLowerCase()}`, { days: today.streak.current })}
          </p>
        </div>

        {#if review && review.items.length}
          <section
            class="flex items-center gap-3 rounded-2xl border px-4 py-3 {review.isCompleted
              ? 'border-emerald-200 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950'
              : 'border-violet-200 bg-violet-50 dark:border-violet-900 dark:bg-violet-950'}"
            data-testid="office-today-review"
            data-completed={review.isCompleted}
          >
            <span
              class="flex size-10 flex-none items-center justify-center rounded-full text-white {review.isCompleted
                ? 'bg-emerald-500'
                : 'bg-violet-500'}"
            >
              {#if review.isCompleted}
                <CheckIcon class="custom size-5" aria-hidden="true" />
              {:else}
                <BrainIcon class="custom size-5" aria-hidden="true" />
              {/if}
            </span>
            <div class="min-w-0 flex-1">
              <p class="ui:text-foreground text-sm font-semibold">{$t('office.review.title')}</p>
              <p class="ui:text-muted-foreground text-xs">
                {review.isCompleted
                  ? $t('office.review.done_today')
                  : $t('office.review.invite', {
                      count: reviewLeft,
                      xp: review.reward.xp,
                      coin: review.reward.coin
                    })}
              </p>
            </div>
            <Button
              size="sm"
              variant={review.isCompleted ? 'outline' : 'default'}
              testId="office-open-review"
              onclick={() => onReview?.()}
            >
              {review.isCompleted ? $t('office.review.see') : $t('office.review.start')}
            </Button>
          </section>
        {/if}

        {#if today.lastCall}
          {@const call = today.lastCall}
          <section
            class="ui:border-border space-y-2 rounded-2xl border px-4 py-3"
            aria-label={$t('office.today.coach.label')}
            data-testid="office-coach"
          >
            <p class="ui:text-muted-foreground text-xs font-medium">{$t('office.today.coach.label')}</p>
            <p class="ui:text-foreground text-sm">
              {$t(call.passed ? 'office.today.coach.passed' : 'office.today.coach.not_passed', {
                scenario: call.scenarioTitle,
                score: call.score ?? 0
              })}
            </p>
            {#if call.improvement}
              <p class="ui:bg-muted ui:text-foreground rounded-xl px-3 py-2 text-sm">
                <span class="font-semibold">{$t('office.today.coach.focus')}</span>
                {call.improvement}
              </p>
            {/if}
            <div class="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" href="/lms/practice/calls/{call.callId}" onclick={onLeave}>
                {$t('office.today.coach.review')}
              </Button>
              {#if !call.passed}
                <Button size="sm" href="/lms/practice/{call.scenarioId}" onclick={onLeave}>
                  {$t('office.today.coach.retry')}
                </Button>
              {/if}
            </div>
          </section>
        {/if}

        {#if showStreak}
          <section
            class="ui:border-border flex items-center gap-3 rounded-2xl border px-4 py-3"
            aria-label={$t('office.today.streak.label')}
          >
            <span
              class="flex size-10 flex-none items-center justify-center rounded-full {today.streak.hasLearnedToday
                ? 'bg-orange-500 text-white'
                : 'bg-orange-100 text-orange-600 dark:bg-orange-950 dark:text-orange-300'}"
            >
              <FlameIcon class="custom size-5" aria-hidden="true" />
            </span>
            <div class="min-w-0 flex-1">
              <p
                class="ui:text-foreground text-sm font-semibold"
                data-testid="office-streak"
                data-days={today.streak.current}
              >
                {today.streak.current > 0
                  ? $t('office.today.streak.current', { days: today.streak.current })
                  : $t('office.today.streak.none')}
              </p>
              <p class="ui:text-muted-foreground text-xs">
                {$t('office.today.streak.detail', { week: today.streak.daysThisWeek, longest: today.streak.longest })}
              </p>
            </div>
          </section>
        {/if}

        <section
          class="ui:border-border space-y-2 rounded-2xl border px-4 py-3"
          aria-label={$t('office.today.freezes.label')}
          data-testid="office-streak-freezes"
          data-monthly-left={today.freezes.monthlyLeft}
          data-owned={today.freezes.owned}
        >
          {#if today.freezes.recentlyProtected.length}
            <p
              class="rounded-xl bg-sky-50 px-3 py-2 text-sm text-sky-900 dark:bg-sky-950 dark:text-sky-100"
              role="status"
              data-testid="office-streak-protected"
            >
              {$t('office.today.freezes.protected', {
                days: today.freezes.recentlyProtected.map(shortDate).join(', ')
              })}
            </p>
          {/if}
          <div class="flex items-center gap-3">
            <span
              class="flex size-10 flex-none items-center justify-center rounded-full bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300"
            >
              <ShieldCheckIcon class="custom size-5" aria-hidden="true" />
            </span>
            <div class="min-w-0 flex-1">
              <p class="ui:text-foreground text-sm font-semibold">{$t('office.today.freezes.label')}</p>
              <p class="ui:text-muted-foreground text-xs">
                {$t('office.today.freezes.status', {
                  monthly: today.freezes.monthlyLeft,
                  allowance: today.freezes.monthlyAllowance,
                  owned: today.freezes.owned,
                  max: today.freezes.maxOwned
                })}
              </p>
            </div>
            <Button
              size="sm"
              variant="outline"
              disabled={!canBuyFreeze}
              loading={officeApi.isBuyingFreeze}
              title={today.freezes.owned >= today.freezes.maxOwned
                ? $t('office.today.freezes.full')
                : coinBalance < today.freezes.price
                  ? $t('office.today.freezes.short', { coin: today.freezes.price - coinBalance })
                  : ''}
              testId="office-buy-freeze"
              onclick={() => officeApi.buyStreakFreeze()}
            >
              {$t('office.today.freezes.buy', { price: today.freezes.price })}
            </Button>
          </div>
          <p class="ui:text-muted-foreground text-[0.7rem]">{$t('office.today.freezes.how')}</p>
        </section>

        <section>
          <div class="mb-2 flex items-baseline justify-between">
            <h3 class="ui:text-foreground text-sm font-semibold">{$t('office.today.missions_title')}</h3>
            {#if today.missions.length}
              <span class="ui:text-muted-foreground text-xs tabular-nums">{doneCount}/{today.missions.length}</span>
            {/if}
          </div>

          {#if today.missions.length}
            <ul class="space-y-2">
              {#each today.missions as mission (mission.id)}
                <li
                  class="ui:border-border flex items-center gap-3 rounded-2xl border px-3 py-3 {mission.isDone
                    ? 'opacity-70'
                    : ''}"
                  data-testid="office-mission"
                  data-done={mission.isDone}
                >
                  <span
                    class="flex size-9 flex-none items-center justify-center rounded-xl {mission.isDone
                      ? 'bg-emerald-500 text-white'
                      : 'bg-[var(--brand-blue)]/10 text-[var(--brand-blue)]'}"
                  >
                    {#if mission.isDone}
                      <CheckIcon class="custom size-5" aria-hidden="true" />
                    {:else if mission.targetType === 'lesson'}
                      <BookOpenIcon class="custom size-5" aria-hidden="true" />
                    {:else}
                      <HeadsetIcon class="custom size-5" aria-hidden="true" />
                    {/if}
                  </span>
                  <div class="min-w-0 flex-1">
                    <p class="ui:text-foreground truncate text-sm font-semibold">{titleOf(mission)}</p>
                    <p class="ui:text-muted-foreground truncate text-xs">{reasonOf(mission)}</p>
                    <p class="ui:text-muted-foreground mt-0.5 text-xs">
                      {$t('office.today.minutes', { minutes: mission.estimatedMinutes })} ·
                      {$t('office.today.reward', { xp: today.missionReward.xp, coin: today.missionReward.coin })}
                    </p>
                  </div>
                  {#if !mission.isDone}
                    <Button size="sm" href={missionHref(mission)} onclick={() => onStart(mission)}>
                      {$t('office.today.start')}
                    </Button>
                  {/if}
                </li>
              {/each}
            </ul>
            <p
              class="mt-3 rounded-xl px-3 py-2 text-xs {today.planReward.isEarned
                ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
                : 'ui:bg-muted ui:text-muted-foreground'}"
            >
              {$t(today.planReward.isEarned ? 'office.today.plan_earned' : 'office.today.plan_bonus', {
                xp: today.planReward.xp,
                coin: today.planReward.coin
              })}
            </p>
          {:else}
            <p class="ui:text-muted-foreground text-sm">{$t('office.today.empty')}</p>
          {/if}
        </section>
      </div>
    {/if}
  </Sheet.Content>
</Sheet.Root>
