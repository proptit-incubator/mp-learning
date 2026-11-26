<script lang="ts">
  import { untrack } from 'svelte';
  import { Button } from '@cio/ui/base/button';
  import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
  import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
  import PhoneCallIcon from '@lucide/svelte/icons/phone-call';
  import { locale, t } from '$lib/utils/functions/translations';
  import { currentOrg } from '$lib/utils/store/org';
  import { profile } from '$lib/utils/store/user';
  import SectionCard from '$features/ui/section-card.svelte';
  import { MyPracticeAssignmentsApi } from '../api/my-practice-assignments.svelte';
  import { isPracticeAssignmentOverdue } from '../utils/practice-assignment-deadline';
  import type { MyPracticeAssignments } from '../utils/types';

  const assignmentsApi = new MyPracticeAssignmentsApi();
  const scope = $derived($profile.id && $currentOrg.id ? $currentOrg.id + ':' + $profile.id : '');
  let response = $state<{ scope: string; assignments: MyPracticeAssignments | null } | null>(null);
  const assignments = $derived(scope && response?.scope === scope ? response.assignments : undefined);
  const dateFormatter = $derived(
    new Intl.DateTimeFormat($locale || 'vi', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Ho_Chi_Minh'
    })
  );

  $effect(() => {
    const requestScope = scope;
    response = null;
    if (!requestScope) return;

    const controller = new AbortController();
    untrack(() => void loadAssignments(requestScope, controller.signal));
    return () => controller.abort();
  });

  async function loadAssignments(requestScope: string, signal: AbortSignal) {
    const result = await assignmentsApi.load(signal);
    if (signal.aborted || requestScope !== scope) return;

    response = { scope: requestScope, assignments: result };
  }
</script>

{#if assignments === null || assignments?.length}
  <SectionCard title={$t('practice.home_assignments.title')} bodyClass="px-2! pb-2!">
    {#snippet action()}
      <Button
        variant="ghost"
        size="sm"
        class="ui:text-primary"
        href="/lms/practice"
        aria-label={$t('practice.home_assignments.view_all_label')}
      >
        {$t('practice.home_assignments.view_all')}<ArrowRightIcon class="size-3.5" aria-hidden="true" />
      </Button>
    {/snippet}
    {#if assignments === null}
      <p role="status" class="ui:text-muted-foreground px-3 pb-3 text-sm">
        {$t('practice.home_assignments.load_error')}
      </p>
    {:else}
      <ul class="ui:divide-border divide-y" data-testid="learning-home-practice-assignments">
        {#each assignments as assignment (assignment.scenarioId)}
          {@const overdue = isPracticeAssignmentOverdue(assignment.dueDate, new Date())}
          <li class="min-w-0">
            <a
              href={'/lms/practice/' + assignment.scenarioId}
              class="group ui:hover:bg-muted/60 ui:focus-visible:ring-ring flex min-w-0 items-start gap-3 rounded-lg p-3 transition-colors focus-visible:ring-2"
            >
              <span class="ui:bg-primary/10 ui:text-primary grid size-9 shrink-0 place-items-center rounded-lg">
                <PhoneCallIcon class="size-4" aria-hidden="true" />
              </span>
              <div class="min-w-0 flex-1 space-y-1">
                <p class="text-sm font-semibold break-words">{assignment.scenarioTitle}</p>
                <p class="text-xs font-medium {overdue ? 'ui:text-warning-foreground' : 'ui:text-muted-foreground'}">
                  {#if assignment.dueDate}
                    {$t(overdue ? 'practice.home_assignments.overdue' : 'practice.home_assignments.due', {
                      date: dateFormatter.format(new Date(assignment.dueDate + 'T00:00:00Z'))
                    })}
                  {:else}
                    {$t('practice.home_assignments.no_due')}
                  {/if}
                </p>
                {#if assignment.note.trim()}
                  <p class="ui:text-muted-foreground text-xs leading-relaxed break-words whitespace-pre-wrap">
                    <span class="font-medium">{$t('practice.home_assignments.guidance')}:</span>
                    {assignment.note}
                  </p>
                {/if}
                <p class="ui:text-primary text-xs font-medium">{$t('practice.home_assignments.open')}</p>
              </div>
              <ChevronRightIcon class="ui:text-muted-foreground mt-2 size-4 shrink-0" aria-hidden="true" />
            </a>
          </li>
        {/each}
      </ul>
    {/if}
  </SectionCard>
{/if}
