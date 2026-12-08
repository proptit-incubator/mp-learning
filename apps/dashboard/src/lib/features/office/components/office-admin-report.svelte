<script lang="ts">
  import { onMount } from 'svelte';
  import { Button } from '@cio/ui/base/button';

  import { t } from '$lib/utils/functions/translations';

  import { officeApi } from '../api/office.svelte';

  const report = $derived(officeApi.adminReport);
  const tiles = $derived(
    report
      ? [
          { key: 'active_learners', value: report.economy.activeLearners.toLocaleString() },
          { key: 'xp_earned', value: report.economy.xpEarned.toLocaleString() },
          { key: 'coin_earned', value: report.economy.coinEarned.toLocaleString() },
          { key: 'coin_spent', value: report.economy.coinSpent.toLocaleString() },
          { key: 'coin_held', value: report.economy.coinHeld.toLocaleString() },
          {
            key: 'missions',
            value: $t('office.admin.report.missions_value', {
              done: report.economy.missionsDone,
              offered: report.economy.missionsOffered
            })
          }
        ]
      : []
  );

  onMount(() => {
    officeApi.adminReport = null;
    void officeApi.loadAdminReport();
  });

  const EVENT_TYPE_KEYS: Record<string, string> = {
    'learning.lesson.completed': 'lesson',
    'practice.call.graded': 'practice',
    'learning.exercise.completed': 'exercise',
    'learning.course.completed': 'course',
    'learning.live.attended': 'live',
    'learning.review.completed': 'review'
  };

  function eventTypeKey(eventType: string): string {
    return EVENT_TYPE_KEYS[eventType] ?? 'lesson';
  }
</script>

{#if !report && officeApi.adminReportState === 'failed'}
  <div class="flex items-center justify-between gap-2 text-sm" role="alert">
    <span class="ui:text-muted-foreground">{$t('office.admin.report.load_failed')}</span>
    <Button size="sm" variant="outline" onclick={() => officeApi.loadAdminReport()}>{$t('office.common.retry')}</Button>
  </div>
{:else if !report}
  <p class="ui:text-muted-foreground text-sm" aria-busy="true">{$t('office.admin.report.loading')}</p>
{:else}
  <div class="space-y-4" data-testid="office-admin-report">
    <div class="flex items-center justify-between gap-2">
      <h4 class="ui:text-foreground text-sm font-semibold">{$t('office.admin.report.title')}</h4>
      <Button size="sm" variant="ghost" onclick={() => officeApi.loadAdminReport()}>
        {$t('office.admin.report.refresh')}
      </Button>
    </div>

    <dl class="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {#each tiles as tile (tile.key)}
        <div class="ui:border-border rounded-xl border px-3 py-2">
          <dt class="ui:text-muted-foreground text-xs">{$t(`office.admin.report.${tile.key}`)}</dt>
          <dd class="ui:text-foreground text-lg font-semibold tabular-nums">{tile.value}</dd>
        </div>
      {/each}
    </dl>

    <p class="ui:text-muted-foreground text-xs">{$t('office.admin.report.queue', report.events)}</p>

    <section class="space-y-2">
      <div class="flex items-center justify-between gap-2">
        <h5 class="ui:text-foreground text-sm font-medium">{$t('office.admin.report.failed_title')}</h5>
        {#if report.events.failed > 0}
          <Button
            size="sm"
            variant="outline"
            loading={officeApi.isRetryingEvents}
            testId="office-admin-retry"
            onclick={() => officeApi.retryFailedEvents()}
          >
            {$t('office.admin.report.retry')}
          </Button>
        {/if}
      </div>
      {#if report.failedEvents.length}
        <ul class="ui:border-border divide-y rounded-xl border text-sm">
          {#each report.failedEvents as event (event.id)}
            <li class="space-y-0.5 px-3 py-2">
              <p class="ui:text-foreground">
                {event.fullname} · {$t(`office.admin.report.event_types.${eventTypeKey(event.eventType)}`)}
                <span class="ui:text-muted-foreground text-xs">· {new Date(event.occurredAt).toLocaleString()}</span>
              </p>
              {#if event.lastError}
                <p class="ui:text-muted-foreground truncate font-mono text-xs" title={event.lastError}>
                  {event.lastError}
                </p>
              {/if}
            </li>
          {/each}
        </ul>
      {:else}
        <p class="ui:text-muted-foreground text-sm">{$t('office.admin.report.failed_empty')}</p>
      {/if}
    </section>

    <section class="space-y-2">
      <h5 class="ui:text-foreground text-sm font-medium">{$t('office.admin.report.mismatch_title')}</h5>
      {#if report.mismatches.length}
        <ul class="space-y-1 text-sm" data-testid="office-admin-mismatches">
          {#each report.mismatches as row (row.profileId)}
            <li class="ui:bg-danger-soft ui:text-danger-foreground rounded-lg px-3 py-1.5">
              {$t('office.admin.report.mismatch_row', {
                name: row.fullname ?? '',
                storedXp: row.storedXp,
                ledgerXp: row.ledgerXp,
                storedCoin: row.storedCoin,
                ledgerCoin: row.ledgerCoin
              })}
            </li>
          {/each}
        </ul>
      {:else}
        <p class="ui:text-muted-foreground text-sm">{$t('office.admin.report.mismatch_ok')}</p>
      {/if}
    </section>
  </div>
{/if}
