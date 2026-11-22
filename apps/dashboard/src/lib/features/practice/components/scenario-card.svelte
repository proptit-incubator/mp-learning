<script lang="ts">
  import { Badge } from '@cio/ui/base/badge';
  import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
  import CircleCheckIcon from '@lucide/svelte/icons/circle-check';

  import { t } from '$lib/utils/functions/translations';
  import CustomerAvatar from './customer-avatar.svelte';
  import DifficultyIndicator from './difficulty-indicator.svelte';
  import type { PracticeHomeScenario } from '$features/practice/utils/types';

  interface Props {
    scenario: PracticeHomeScenario;
    href: string;
    /** Why this scenario is shown, e.g. the skill it was recommended for or who assigned it. */
    reason?: string;
    /** A second line under the reason, e.g. the assigner's note. */
    note?: string;
    highlighted?: boolean;
  }

  let { scenario, href, reason = '', note = '', highlighted = false }: Props = $props();
</script>

<a
  {href}
  class="group ui:hover:border-primary/40 ui:hover:bg-muted/40 flex items-center gap-4 rounded-xl border px-4 py-3.5 transition-colors {highlighted
    ? 'ui:border-primary/30 ui:bg-primary/5'
    : 'ui:bg-card'}"
>
  <CustomerAvatar name={scenario.customerName} />
  <div class="min-w-0 flex-1">
    {#if reason}
      <p class="ui:text-primary mb-0.5 text-xs font-medium">{reason}</p>
    {/if}
    <p class="truncate text-sm font-semibold">{scenario.title}</p>
    {#if note}
      <p class="ui:text-muted-foreground mt-0.5 text-xs italic">“{note}”</p>
    {/if}
    <div class="mt-1.5 flex flex-wrap items-center gap-1.5">
      <DifficultyIndicator difficulty={scenario.difficulty} />
      {#each scenario.skills as skill (skill.id)}
        <Badge variant="secondary" class="h-5 px-1.5 text-[11px] font-normal">{skill.name}</Badge>
      {:else}
        {#if scenario.topic}
          <Badge variant="secondary" class="h-5 px-1.5 text-[11px] font-normal">{scenario.topic}</Badge>
        {/if}
      {/each}
    </div>
  </div>
  <div class="shrink-0 text-right text-xs">
    {#if scenario.passed}
      <span class="ui:text-success-foreground inline-flex items-center gap-1 font-medium">
        <CircleCheckIcon class="size-4" />{$t('practice.status.passed')}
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
  <ChevronRightIcon class="ui:text-muted-foreground size-4 shrink-0 transition-transform group-hover:translate-x-0.5" />
</a>
