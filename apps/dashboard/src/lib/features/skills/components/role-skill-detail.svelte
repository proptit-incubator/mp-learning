<script lang="ts">
  import { daysUntil, isSkillProven } from '@cio/utils/functions/skill-journey';
  import { Button } from '@cio/ui/base/button';
  import BookOpenIcon from '@lucide/svelte/icons/book-open';
  import ClockIcon from '@lucide/svelte/icons/clock';
  import PhoneCallIcon from '@lucide/svelte/icons/phone-call';

  import { t } from '$lib/utils/functions/translations';
  import { getIntlLocale } from '$lib/utils/functions/intl-locale';
  import DifficultyIndicator from '$features/practice/components/difficulty-indicator.svelte';
  import { formatRecordingDate } from '$features/practice/utils/practice-utils';
  import { JOURNEY_STATUS_KEY, JOURNEY_STATUS_PILL, levelsToTarget } from '../utils/role-journey-utils';
  import { SKILL_LEVEL_VALUES, skillLevelKey, skillSourceKey } from '../utils/skill-levels';
  import type { RoleJourneyCourse, RoleJourneyEvidence, RoleJourneyScenario, RoleJourneySkill } from '../utils/types';
  import SkillIcon from './skill-icon.svelte';

  interface Props {
    entry: RoleJourneySkill;
    scenarios: RoleJourneyScenario[];
    courses: RoleJourneyCourse[];
  }

  let { entry, scenarios, courses }: Props = $props();

  const STEP_LIMIT = 3;
  const intlLocale = $derived(getIntlLocale());

  let compare = $state(false);

  const proven = $derived(isSkillProven(entry.status));
  const daysLeft = $derived(entry.validUntil ? daysUntil(entry.validUntil) : null);
  const canCompare = $derived(Boolean(entry.evidence.latest && entry.evidence.first));
  const hasLadder = $derived(entry.skill.levelDescriptors.some((descriptor) => descriptor.trim() !== ''));
</script>

{#snippet clip(evidence: RoleJourneyEvidence, isBefore: boolean)}
  <article class="rounded-xl border p-4 {isBefore ? 'ui:bg-muted/50' : 'ui:bg-card'}">
    <p class="ui:text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
      <span class="ui:text-foreground font-semibold">
        {$t(
          isBefore
            ? 'skills.journey.evidence.before'
            : compare
              ? 'skills.journey.evidence.now'
              : 'skills.journey.evidence.latest'
        )}
        · {formatRecordingDate(evidence.createdAt, intlLocale)}
      </span>
      <span class="rounded-md px-2 py-0.5 font-medium {isBefore ? 'ui:bg-muted' : 'ui:bg-primary/10 ui:text-primary'}">
        {$t(skillLevelKey(evidence.level))}
      </span>
      <span>
        {evidence.ratedByName
          ? $t('skills.journey.evidence.by_reviewer', { name: evidence.ratedByName })
          : $t(skillSourceKey(evidence.source))}
      </span>
    </p>
    {#if evidence.quote}
      <p class="mt-2.5 text-[15px] leading-relaxed font-medium text-pretty">“{evidence.quote}”</p>
    {/if}
    {#if evidence.comment}
      <p class="ui:text-muted-foreground mt-1.5 text-sm">{evidence.comment}</p>
    {/if}
    {#if evidence.recordingUrl}
      <audio class="mt-3 h-9 w-full" controls preload="none" src={evidence.recordingUrl}>
        <track kind="captions" />
      </audio>
    {/if}
    <p class="ui:text-muted-foreground mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
      <span class="min-w-0 truncate">
        {evidence.scenarioTitle ? $t('skills.journey.evidence.scenario', { title: evidence.scenarioTitle }) : ''}
      </span>
      <a href={`/lms/practice/calls/${evidence.callId}`} class="ui:text-primary shrink-0 font-medium hover:underline">
        {$t('skills.journey.evidence.open_call')}
      </a>
    </p>
    {#if !isBefore && !proven && evidence.betterLine}
      <div class="ui:bg-primary/5 mt-3 rounded-lg px-3 py-2.5 text-sm">
        <p class="ui:text-primary mb-0.5 text-[11px] font-semibold">{$t('skills.journey.evidence.better_line')}</p>
        “{evidence.betterLine}”
      </div>
    {/if}
  </article>
{/snippet}

<div
  class="grid gap-7 border-t p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]"
  data-testid="role-skill-detail"
>
  <div class="min-w-0">
    <div class="flex items-start gap-3">
      <SkillIcon icon={entry.skill.icon} size={20} badge />
      <div class="min-w-0">
        <h3 class="text-base leading-snug font-semibold">{entry.skill.name}</h3>
        <p class="ui:text-muted-foreground text-xs">
          {entry.skill.categoryName ?? ''}{entry.isCore
            ? `${entry.skill.categoryName ? ' · ' : ''}${$t('skills.journey.detail.core')}`
            : ''}
        </p>
      </div>
    </div>
    <div class="mt-3 flex flex-wrap gap-1.5 text-xs font-medium">
      <span class="rounded-full px-2.5 py-1 {JOURNEY_STATUS_PILL[entry.status]}">
        {$t(JOURNEY_STATUS_KEY[entry.status], { count: levelsToTarget(entry) })}
      </span>
      {#if entry.source}
        <span class="ui:bg-muted ui:text-muted-foreground rounded-full px-2.5 py-1"
          >{$t(skillSourceKey(entry.source))}</span
        >
      {/if}
      {#if proven && daysLeft !== null}
        <span
          class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 {entry.status === 'EXPIRING'
            ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200'
            : 'ui:bg-muted ui:text-muted-foreground'}"
        >
          <ClockIcon class="custom size-3.5" aria-hidden="true" />
          {$t(entry.status === 'EXPIRING' ? 'skills.journey.detail.expires_in' : 'skills.journey.detail.valid_for', {
            days: daysLeft
          })}
        </span>
      {/if}
    </div>
    {#if entry.status === 'UNVERIFIED'}
      <p class="ui:text-muted-foreground mt-3 text-sm">{$t('skills.journey.detail.unverified_hint')}</p>
    {/if}

    {#if hasLadder}
      <ul class="mt-4 space-y-1">
        {#each SKILL_LEVEL_VALUES as step (step)}
          {@const isCurrent = step === entry.level}
          {@const isTarget = step === entry.targetLevel}
          <li
            class="grid gap-x-3 gap-y-0.5 rounded-lg px-3 py-2.5 text-sm sm:grid-cols-[8rem_minmax(0,1fr)] {isCurrent
              ? 'ui:bg-primary/10'
              : isTarget
                ? 'ui:ring-primary ring-1 ring-inset'
                : 'ui:text-muted-foreground'}"
          >
            <span>
              <span class="ui:text-foreground block font-semibold">{$t(skillLevelKey(step))}</span>
              {#if isCurrent || isTarget}
                <span class="ui:text-primary block text-[11px] font-semibold">
                  {$t(
                    isCurrent && isTarget
                      ? 'skills.journey.detail.here_and_target'
                      : isCurrent
                        ? 'skills.journey.detail.here'
                        : 'skills.journey.detail.target'
                  )}
                </span>
              {/if}
            </span>
            <span>{entry.skill.levelDescriptors[step - 1] ?? ''}</span>
          </li>
        {/each}
      </ul>
    {/if}
  </div>

  <div class="min-w-0">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <p class="ui:text-muted-foreground text-xs font-semibold tracking-wide uppercase">
        {$t('skills.journey.evidence.title')}
      </p>
      {#if canCompare}
        <div class="ui:bg-muted inline-flex rounded-full p-0.5 text-xs font-semibold" role="group">
          <button
            type="button"
            class="rounded-full px-3 py-1 {compare ? 'ui:text-muted-foreground' : 'ui:bg-card shadow-sm'}"
            aria-pressed={!compare}
            onclick={() => (compare = false)}
          >
            {$t('skills.journey.evidence.view_latest')}
          </button>
          <button
            type="button"
            class="rounded-full px-3 py-1 {compare ? 'ui:bg-card shadow-sm' : 'ui:text-muted-foreground'}"
            aria-pressed={compare}
            onclick={() => (compare = true)}
          >
            {$t('skills.journey.evidence.view_compare')}
          </button>
        </div>
      {/if}
    </div>

    {#if entry.evidence.latest}
      <div class="mt-3 space-y-2.5">
        {#if compare && entry.evidence.first}
          {@render clip(entry.evidence.first, true)}
        {/if}
        {@render clip(entry.evidence.latest, false)}
      </div>
    {:else}
      <p class="ui:text-muted-foreground mt-3 rounded-xl border border-dashed p-5 text-sm">
        {$t('skills.journey.evidence.empty')}
      </p>
    {/if}

    {#if !proven || entry.status === 'EXPIRING'}
      <div class="mt-5">
        <p class="ui:text-muted-foreground text-xs font-semibold tracking-wide uppercase">
          {$t(entry.status === 'EXPIRING' ? 'skills.journey.detail.keep_title' : 'skills.journey.detail.steps_title')}
        </p>
        {#if scenarios.length === 0 && courses.length === 0}
          <p class="ui:text-muted-foreground mt-2 text-sm">{$t('skills.profile.no_recommendations')}</p>
        {:else}
          <ul class="mt-2.5 space-y-2">
            {#each scenarios.slice(0, STEP_LIMIT) as scenario (scenario.id)}
              <li class="flex items-center gap-3 rounded-lg border px-3.5 py-2.5">
                <PhoneCallIcon class="ui:text-primary size-4 shrink-0" aria-hidden="true" />
                <span class="min-w-0 flex-1">
                  <span class="block truncate text-sm font-semibold">{scenario.title}</span>
                  <span class="ui:text-muted-foreground flex flex-wrap items-center gap-x-2 text-xs">
                    <DifficultyIndicator difficulty={scenario.difficulty} />
                    {$t('skills.journey.practice.max_level', { level: $t(skillLevelKey(scenario.maxLevel)) })}
                  </span>
                </span>
                <Button href={`/lms/practice/${scenario.id}`} size="sm" variant="outline">
                  {$t('skills.journey.practice.call')}
                </Button>
              </li>
            {/each}
            {#each courses.slice(0, STEP_LIMIT) as course (course.id)}
              <li class="flex items-center gap-3 rounded-lg border px-3.5 py-2.5">
                <BookOpenIcon class="ui:text-primary size-4 shrink-0" aria-hidden="true" />
                <span class="min-w-0 flex-1">
                  <span class="block truncate text-sm font-semibold">{course.title}</span>
                  <span class="ui:text-muted-foreground block text-xs">
                    {$t('skills.journey.detail.course_builds', { level: $t(skillLevelKey(course.level)) })}
                  </span>
                </span>
                <Button href={`/lms/explore/${course.id}`} size="sm" variant="outline">
                  {$t('skills.journey.detail.open_course')}
                </Button>
              </li>
            {/each}
          </ul>
        {/if}
      </div>
    {/if}
  </div>
</div>
