<script lang="ts">
  import { untrack } from 'svelte';
  import { Button } from '@cio/ui/base/button';
  import { Badge } from '@cio/ui/base/badge';
  import TargetIcon from '@lucide/svelte/icons/target';
  import { locale, t } from '$lib/utils/functions/translations';
  import { skillsApi } from '$features/skills/api/skills.svelte';
  import type { PersonalSkillPlan } from '$features/skills/utils/types';
  import {
    datedPersonalSkills,
    formatPersonalTargetDate,
    personalTargetDateStatus
  } from '$features/skills/utils/personal-skill-target-date';

  let { now }: { now: Date } = $props();
  let plan = $state<PersonalSkillPlan | null>(null);
  let loading = $state(true);
  let error = $state(false);
  let attempt = $state(0);
  const items = $derived(plan ? datedPersonalSkills(plan) : []);

  $effect(() => {
    const currentAttempt = attempt;
    const controller = new AbortController();
    untrack(() => void load(currentAttempt, controller.signal));
    return () => controller.abort();
  });

  async function load(currentAttempt: number, signal: AbortSignal) {
    loading = true;
    error = false;
    const result = await skillsApi.loadPersonalPlan(signal);
    if (signal.aborted || currentAttempt !== attempt) return;

    plan = result.plan;
    error = !result.plan && result.errorKey !== 'skills.plan.unavailable';
    loading = false;
  }
</script>

{#if loading}
  <p role="status" data-testid="agenda-personal-goals-loading" class="ui:text-muted-foreground text-sm">
    {$t('skills.plan.agenda_loading')}
  </p>
{:else if error}
  <div role="alert" class="ui:bg-card flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4">
    <p class="text-sm">{$t('skills.plan.agenda_error')}</p>
    <Button variant="outline" size="sm" class="min-h-10" onclick={() => attempt++}>{$t('skills.plan.retry')}</Button>
  </div>
{:else if items.length}
  <section aria-labelledby="agenda-personal-goals-title" data-testid="agenda-personal-goals" class="min-w-0 space-y-3">
    <div>
      <h2 id="agenda-personal-goals-title" class="flex items-center gap-2 text-base font-semibold">
        <TargetIcon class="ui:text-primary size-5 shrink-0" aria-hidden="true" />{$t('skills.plan.agenda_title')}
      </h2>
      <p class="ui:text-muted-foreground mt-1 text-sm">{$t('skills.plan.agenda_description')}</p>
    </div>
    <ul class="ui:bg-card ui:divide-border divide-y overflow-hidden rounded-xl border">
      {#each items as item (item.skillId)}
        <li
          class="flex min-w-0 flex-wrap items-center justify-between gap-2 p-4"
          data-testid="agenda-item-personal-skill"
        >
          <div class="min-w-0 space-y-1">
            <p class="font-semibold break-words">{item.name}</p>
            <time datetime={item.targetDate} class="ui:text-muted-foreground text-sm tabular-nums">
              {formatPersonalTargetDate(item.targetDate, $locale)}
            </time>
          </div>
          <Badge variant="secondary"
            >{$t('skills.plan.date_status.' + personalTargetDateStatus(item.targetDate, now))}</Badge
          >
        </li>
      {/each}
    </ul>
    <Button href="/lms/skills#personal-plan-title" variant="outline" class="min-h-11"
      >{$t('skills.plan.agenda_open')}</Button
    >
  </section>
{/if}
