<script lang="ts">
  import BadgeCheckIcon from '@lucide/svelte/icons/badge-check';
  import CheckIcon from '@lucide/svelte/icons/check';
  import ClockIcon from '@lucide/svelte/icons/clock';

  import { t } from '$lib/utils/functions/translations';
  import {
    JOURNEY_STATUS_KEY,
    JOURNEY_STATUS_RING,
    JOURNEY_STATUS_TEXT,
    levelsToTarget,
    provenSkillCount
  } from '../utils/role-journey-utils';
  import type { RoleJourney } from '../utils/types';
  import SkillIcon from './skill-icon.svelte';
  import SkillLevelMeter from './skill-level-meter.svelte';

  interface Props {
    journey: RoleJourney;
    selectedSkillId: string | null;
    onselect: (skillId: string) => void;
  }

  let { journey, selectedSkillId, onselect }: Props = $props();

  const total = $derived(journey.skills.length);
  const proven = $derived(provenSkillCount(journey.skills));
  const isReady = $derived(journey.readiness === 'READY');
  const railInset = $derived(`${50 / (total + 1)}%`);
</script>

<div class="overflow-x-auto px-2 pt-5 pb-3">
  <ol
    class="relative grid"
    style="grid-template-columns: repeat({total + 1}, minmax(7.25rem, 1fr)); min-width: {(total + 1) * 7.25}rem"
    data-testid="role-journey-track"
  >
    <li
      class="ui:bg-border absolute top-7 h-1 rounded-full"
      style="left: {railInset}; right: {railInset}"
      aria-hidden="true"
    ></li>
    {#each journey.skills as entry (entry.skill.id)}
      {@const isSelected = entry.skill.id === selectedSkillId}
      <li class="relative">
        <button
          type="button"
          class="group flex w-full flex-col items-center gap-2 rounded-xl px-1.5 pb-2 text-center"
          aria-pressed={isSelected}
          onclick={() => onselect(entry.skill.id)}
        >
          <span
            class="ui:bg-card relative grid size-14 place-items-center rounded-full border-2 transition-transform group-hover:-translate-y-0.5 {JOURNEY_STATUS_RING[
              entry.status
            ]} {isSelected ? 'ui:ring-primary/20 ring-4' : ''}"
          >
            <SkillIcon icon={entry.skill.icon} size={22} />
            {#if entry.status === 'PROVEN'}
              <span
                class="ui:border-card absolute -right-1 -bottom-1 grid size-5 place-items-center rounded-full border-2 bg-emerald-500 text-white"
              >
                <CheckIcon class="custom size-3" strokeWidth={3} aria-hidden="true" />
              </span>
            {:else if entry.status === 'EXPIRING'}
              <span
                class="ui:border-card absolute -right-1 -bottom-1 grid size-5 place-items-center rounded-full border-2 bg-amber-500 text-white"
              >
                <ClockIcon class="custom size-3" strokeWidth={3} aria-hidden="true" />
              </span>
            {/if}
          </span>
          <span
            class="flex min-h-8 items-center text-xs leading-tight font-semibold text-balance {isSelected
              ? 'ui:text-primary'
              : ''}"
          >
            {entry.skill.name}
          </span>
          <SkillLevelMeter level={entry.level} targetLevel={entry.targetLevel} barOnly />
          <span class="text-[11px] {JOURNEY_STATUS_TEXT[entry.status]}">
            {$t(JOURNEY_STATUS_KEY[entry.status], { count: levelsToTarget(entry) })}
          </span>
        </button>
      </li>
    {/each}
    <li class="relative flex flex-col items-center gap-2 px-1.5 pb-2 text-center">
      <span
        class="relative grid size-14 place-items-center rounded-full border-2 {isReady
          ? 'border-emerald-500 bg-emerald-500 text-white'
          : 'ui:bg-card ui:text-muted-foreground ui:border-muted-foreground/40'}"
      >
        <BadgeCheckIcon class="custom size-6" aria-hidden="true" />
      </span>
      <span class="flex min-h-8 items-center text-xs leading-tight font-semibold text-balance">
        {$t('skills.journey.track.ready')}
      </span>
      <span class="text-[11px] {isReady ? 'text-emerald-700 dark:text-emerald-300' : 'ui:text-muted-foreground'}">
        {isReady ? $t('skills.journey.track.ready_done') : $t('skills.journey.track.ready_progress', { proven, total })}
      </span>
    </li>
  </ol>
</div>
