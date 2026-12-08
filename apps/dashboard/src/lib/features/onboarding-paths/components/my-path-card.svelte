<script lang="ts">
  import { Badge } from '@cio/ui/base/badge';
  import { PercentRingProgress } from '@cio/ui/custom/percent-ring-progress';
  import BriefcaseIcon from '@lucide/svelte/icons/briefcase';
  import CalendarClockIcon from '@lucide/svelte/icons/calendar-clock';
  import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';

  import { t } from '$lib/utils/functions/translations';
  import { formatDueDay, readyLabelKey, stageDisplayTitle } from '../utils/onboarding-path-utils';
  import type { MyOnboardingPathSummary } from '../utils/types';

  interface Props {
    path: MyOnboardingPathSummary;
  }

  let { path }: Props = $props();
</script>

<a
  href={`/lms/onboarding-paths/${path.id}`}
  class="ui:bg-card ui:hover:border-primary/40 flex items-start gap-4 rounded-2xl border p-5 transition-colors"
  data-testid="my-onboarding-path-card"
>
  <PercentRingProgress value={path.progress.percent} size="default" />
  <div class="min-w-0 flex-1">
    <div class="flex flex-wrap items-center gap-2">
      <h3 class="truncate text-base font-semibold">{path.title}</h3>
      {#if path.progress.isReady}
        <Badge variant="success">{$t(readyLabelKey(path.kind))}</Badge>
      {:else if path.isOverdue}
        <Badge variant="destructive">{$t('onboarding_paths.progress.overdue')}</Badge>
      {/if}
      {#if path.source === 'SELF'}
        <Badge variant="outline">{$t('onboarding_paths.learner.self_joined')}</Badge>
      {/if}
    </div>
    <div class="ui:text-muted-foreground mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm">
      {#if path.jobRoleName}
        <span class="inline-flex items-center gap-1.5"><BriefcaseIcon size={14} />{path.jobRoleName}</span>
      {/if}
      {#if path.dueDate}
        <span class="inline-flex items-center gap-1.5">
          <CalendarClockIcon size={14} />
          {$t('onboarding_paths.learner.due', { date: formatDueDay(path.dueDate) })}
        </span>
      {/if}
    </div>
    <p class="mt-3 text-sm">
      {$t('onboarding_paths.learner.stages_done', { done: path.stagesDone, total: path.stageCount })}
      · {$t('onboarding_paths.progress.done_of', { done: path.progress.doneCount, total: path.progress.requiredCount })}
    </p>
    {#if path.currentStage && !path.progress.isReady}
      <p class="ui:text-muted-foreground mt-1 truncate text-xs">
        {$t('onboarding_paths.learner.current_stage', { stage: stageDisplayTitle(path.currentStage, $t) })}
      </p>
    {/if}
  </div>
  <ChevronRightIcon size={18} class="ui:text-muted-foreground custom mt-1 shrink-0" />
</a>
