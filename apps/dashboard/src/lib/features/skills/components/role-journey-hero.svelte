<script lang="ts">
  import BanknoteIcon from '@lucide/svelte/icons/banknote';
  import FileTextIcon from '@lucide/svelte/icons/file-text';

  import { t } from '$lib/utils/functions/translations';
  import { skillsApi } from '../api/skills.svelte';
  import { formatSalaryRange } from '../utils/job-role-utils';
  import { provenSkillCount } from '../utils/role-journey-utils';
  import type { RoleJourney } from '../utils/types';

  interface Props {
    journey: RoleJourney;
  }

  let { journey }: Props = $props();

  const RING_RADIUS = 52;
  const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

  const total = $derived(journey.skills.length);
  const proven = $derived(provenSkillCount(journey.skills));
  const ringOffset = $derived(total ? RING_LENGTH * (1 - proven / total) : RING_LENGTH);
  const salary = $derived(formatSalaryRange(journey.role.salaryMin, journey.role.salaryMax));
  const remaining = $derived(total - proven);
</script>

<section
  class="role-hero relative grid gap-6 overflow-hidden rounded-2xl p-6 text-white sm:p-8 md:grid-cols-[minmax(0,1fr)_auto] md:items-center"
  data-testid="role-journey-hero"
>
  <div class="relative min-w-0">
    <p class="text-[11px] font-medium tracking-[.12em] text-white/90 uppercase">
      {$t(journey.isCurrent ? 'skills.journey.hero.current' : 'skills.journey.hero.other')}
    </p>
    <h1 class="mt-1.5 text-2xl leading-tight font-semibold tracking-tight text-balance sm:text-[28px]">
      {journey.role.name}
    </h1>
    {#if journey.role.description}
      <p class="mt-2 line-clamp-2 max-w-2xl text-sm text-white/90">{journey.role.description}</p>
    {/if}
    {#if salary || journey.role.jdFileKey}
      <div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-white/90">
        {#if salary}
          <span class="inline-flex items-center gap-1.5"
            ><BanknoteIcon class="custom size-4" aria-hidden="true" />{salary}</span
          >
        {/if}
        {#if journey.role.jdFileKey}
          <button
            type="button"
            class="inline-flex items-center gap-1.5 underline-offset-4 hover:underline"
            title={journey.role.jdFileName}
            onclick={() => skillsApi.openJobDescription(journey.role.jdFileKey)}
          >
            <FileTextIcon class="custom size-4" aria-hidden="true" />{$t('skills.roles.jd_open')}
          </button>
        {/if}
      </div>
    {/if}
    <p class="mt-4 border-t border-white/25 pt-4 text-sm">
      {#if remaining === 0}
        {$t('skills.journey.hero.all_proven', { total })}
      {:else}
        {$t('skills.journey.hero.remaining', { count: remaining })}
      {/if}
    </p>
  </div>

  <div class="relative flex items-center gap-4">
    <div
      class="relative size-32 shrink-0"
      role="img"
      aria-label={$t('skills.journey.hero.ring_label', { proven, total })}
    >
      <svg viewBox="0 0 120 120" class="size-full -rotate-90" aria-hidden="true">
        <circle cx="60" cy="60" r={RING_RADIUS} fill="none" stroke="white" stroke-opacity=".25" stroke-width="9" />
        <circle
          cx="60"
          cy="60"
          r={RING_RADIUS}
          fill="none"
          stroke="white"
          stroke-width="9"
          stroke-linecap="round"
          stroke-dasharray={RING_LENGTH}
          stroke-dashoffset={ringOffset}
          class="ring-value"
        />
      </svg>
      <div class="absolute inset-0 grid place-content-center text-center">
        <span class="text-3xl leading-none font-bold tracking-tight tabular-nums">{proven}/{total}</span>
        <span class="mt-1 text-[11px] text-white/85">{$t('skills.journey.hero.ring_unit')}</span>
      </div>
    </div>
    <p class="max-w-40 text-[13px] leading-snug text-white/90">{$t('skills.journey.hero.ring_caption')}</p>
  </div>
</section>

<style>
  .role-hero {
    background: linear-gradient(110deg, var(--brand-blue) 0%, var(--brand-blue) 42%, var(--brand-cyan) 100%);
  }
  .ring-value {
    transition: stroke-dashoffset 0.6s cubic-bezier(0.22, 1, 0.36, 1);
  }
  @media (prefers-reduced-motion: reduce) {
    .ring-value {
      transition: none;
    }
  }
</style>
