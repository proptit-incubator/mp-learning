<script lang="ts">
  import { daysUntil } from '@cio/utils/functions/skill-journey';
  import { Button } from '@cio/ui/base/button';
  import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
  import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
  import PhoneCallIcon from '@lucide/svelte/icons/phone-call';

  import { t } from '$lib/utils/functions/translations';
  import CustomerAvatar from '$features/practice/components/customer-avatar.svelte';
  import DifficultyIndicator from '$features/practice/components/difficulty-indicator.svelte';
  import { skillLevelKey } from '../utils/skill-levels';
  import { provenSkillCount } from '../utils/role-journey-utils';
  import type { RoleJourney } from '../utils/types';

  interface Props {
    journey: RoleJourney;
  }

  let { journey }: Props = $props();

  const action = $derived(journey.nextAction);
  const scenario = $derived(journey.scenarios.find((candidate) => candidate.id === action?.scenarioId) ?? null);
  const entry = $derived(journey.skills.find((candidate) => candidate.skill.id === action?.skillId) ?? null);
  const allProven = $derived(provenSkillCount(journey.skills) === journey.skills.length);
  const reason = $derived.by(() => {
    if (!entry || !action) return '';

    const skill = entry.skill.name;
    if (action.kind === 'RENEW') {
      return $t('skills.journey.next.reason_renew', {
        skill,
        days: entry.validUntil ? daysUntil(entry.validUntil) : 0
      });
    }
    if (entry.status === 'UNVERIFIED') return $t('skills.journey.next.reason_unverified', { skill });
    if (entry.status === 'NONE') return $t('skills.journey.next.reason_none', { skill });

    return $t('skills.journey.next.reason_below', { skill });
  });
  const reachableLevel = $derived(scenario && entry ? Math.min(scenario.maxLevel, entry.targetLevel) : null);
</script>

{#if action && scenario && entry}
  <section
    class="ui:border-primary/25 ui:bg-primary/5 flex flex-wrap items-center gap-4 rounded-2xl border p-5"
    data-testid="role-next-action"
  >
    <CustomerAvatar name={scenario.customerName} size="lg" />
    <div class="min-w-0 flex-1 basis-64">
      <p class="ui:text-primary text-xs font-semibold tracking-wide uppercase">
        {$t(action.kind === 'RENEW' ? 'skills.journey.next.eyebrow_renew' : 'skills.journey.next.eyebrow_practice')}
      </p>
      <h2 class="mt-0.5 text-lg leading-snug font-semibold text-balance">{scenario.title}</h2>
      <p class="mt-1 max-w-prose text-sm">{reason}</p>
      <div class="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
        <DifficultyIndicator difficulty={scenario.difficulty} />
        {#if action.kind === 'PRACTICE' && reachableLevel}
          <span class="inline-flex items-center gap-1.5">
            <span class="ui:bg-background rounded-md border px-2 py-0.5">
              {entry.level === null || entry.status === 'UNVERIFIED'
                ? $t('skills.journey.status.none')
                : $t(skillLevelKey(entry.level))}
            </span>
            <ArrowRightIcon class="ui:text-muted-foreground size-3.5" aria-hidden="true" />
            <span class="ui:bg-primary/10 ui:text-primary rounded-md px-2 py-0.5 font-medium">
              {$t(skillLevelKey(reachableLevel))}
            </span>
          </span>
        {/if}
      </div>
    </div>
    <Button href={`/lms/practice/${scenario.id}`} size="lg" class="shrink-0" testId="role-next-action-start">
      <PhoneCallIcon class="size-4" />
      {$t('skills.journey.next.start')}
    </Button>
  </section>
{:else if allProven}
  <section
    class="flex items-center gap-3 rounded-2xl border border-emerald-300 bg-emerald-50 p-5 dark:border-emerald-800 dark:bg-emerald-950/30"
    data-testid="role-next-action"
  >
    <CircleCheckIcon class="size-6 shrink-0 text-emerald-600 dark:text-emerald-300" aria-hidden="true" />
    <div>
      <h2 class="font-semibold">{$t('skills.journey.next.ready_title')}</h2>
      <p class="ui:text-muted-foreground text-sm">{$t('skills.journey.next.ready_description')}</p>
    </div>
  </section>
{:else}
  <section class="ui:bg-card rounded-2xl border border-dashed p-5" data-testid="role-next-action">
    <h2 class="font-semibold">{$t('skills.journey.next.no_scenario_title')}</h2>
    <p class="ui:text-muted-foreground text-sm">{$t('skills.journey.next.no_scenario_description')}</p>
  </section>
{/if}
