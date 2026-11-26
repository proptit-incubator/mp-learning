<script lang="ts">
  import { isSkillProven } from '@cio/utils/functions/skill-journey';
  import { Button } from '@cio/ui/base/button';
  import CircleCheckIcon from '@lucide/svelte/icons/circle-check';

  import { t } from '$lib/utils/functions/translations';
  import CustomerAvatar from '$features/practice/components/customer-avatar.svelte';
  import DifficultyIndicator from '$features/practice/components/difficulty-indicator.svelte';
  import {
    JOURNEY_STATUS_KEY,
    JOURNEY_STATUS_PILL,
    levelsToTarget,
    sortByWorkNeeded
  } from '../utils/role-journey-utils';
  import { skillLevelKey } from '../utils/skill-levels';
  import type { RoleJourney } from '../utils/types';
  import SkillIcon from './skill-icon.svelte';
  import SkillLevelMeter from './skill-level-meter.svelte';

  interface Props {
    journey: RoleJourney;
  }

  let { journey }: Props = $props();

  const groups = $derived(
    sortByWorkNeeded(journey.skills).map((entry) => ({
      entry,
      scenarios: journey.scenarios.filter((scenario) => scenario.skillIds.includes(entry.skill.id))
    }))
  );
</script>

<div class="space-y-4" data-testid="role-practice-list">
  <header>
    <h2 class="text-base font-semibold">{$t('skills.journey.practice.title')}</h2>
    <p class="ui:text-muted-foreground text-sm">{$t('skills.journey.practice.hint')}</p>
  </header>

  {#each groups as { entry, scenarios } (entry.skill.id)}
    {@const needsWork = !isSkillProven(entry.status) || entry.status === 'EXPIRING'}
    <section class="ui:bg-card overflow-hidden rounded-2xl border">
      <div class="flex flex-wrap items-center gap-x-3 gap-y-2 px-5 py-4">
        <SkillIcon icon={entry.skill.icon} badge />
        <h3 class="mr-auto min-w-0 text-sm font-semibold">{entry.skill.name}</h3>
        <SkillLevelMeter level={entry.level} targetLevel={entry.targetLevel} barOnly />
        <span class="rounded-full px-2.5 py-1 text-xs font-medium {JOURNEY_STATUS_PILL[entry.status]}">
          {$t(JOURNEY_STATUS_KEY[entry.status], { count: levelsToTarget(entry) })}
        </span>
      </div>
      {#each scenarios as scenario, index (scenario.id)}
        <div class="flex flex-wrap items-center gap-x-4 gap-y-3 border-t px-5 py-3.5">
          <CustomerAvatar name={scenario.customerName} />
          <div class="min-w-0 flex-1 basis-56">
            <p class="text-sm font-semibold">{scenario.title}</p>
            <p class="ui:text-muted-foreground mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
              <DifficultyIndicator difficulty={scenario.difficulty} />
              <span>{$t('skills.journey.practice.max_level', { level: $t(skillLevelKey(scenario.maxLevel)) })}</span>
            </p>
          </div>
          <div class="ml-auto flex items-center gap-4">
            <div class="text-right text-xs">
              {#if scenario.passed}
                <span class="ui:text-success-foreground inline-flex items-center gap-1 font-medium">
                  <CircleCheckIcon class="size-4" aria-hidden="true" />{$t('practice.status.passed')}
                </span>
              {:else if scenario.attempts > 0}
                <span class="ui:text-warning-foreground font-medium">{$t('practice.status.not_passed')}</span>
              {:else}
                <span class="ui:text-muted-foreground">{$t('practice.status.new')}</span>
              {/if}
              {#if scenario.attempts > 0}
                <span class="ui:text-muted-foreground block">
                  {$t('practice.status.attempts', { count: scenario.attempts, best: scenario.bestScore ?? '–' })}
                </span>
              {/if}
            </div>
            <Button
              href={`/lms/practice/${scenario.id}`}
              size="sm"
              variant={needsWork && index === 0 ? 'default' : 'outline'}
            >
              {$t('skills.journey.practice.call')}
            </Button>
          </div>
        </div>
      {:else}
        <p class="ui:text-muted-foreground border-t px-5 py-3.5 text-sm">{$t('skills.journey.practice.empty_skill')}</p>
      {/each}
    </section>
  {/each}
</div>
