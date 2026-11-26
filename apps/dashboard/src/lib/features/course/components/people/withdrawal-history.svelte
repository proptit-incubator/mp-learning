<script lang="ts">
  import { onMount } from 'svelte';
  import { Button } from '@cio/ui/base/button';
  import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
  import { locale, t } from '$lib/utils/functions/translations';
  import { WithdrawalHistoryApi } from '$features/course/api/withdrawal-history.svelte';

  let {
    courseId,
    organizationId,
    courseTitle,
    onClose
  }: { courseId: string; organizationId: string; courseTitle: string; onClose: () => void } = $props();

  const api = new WithdrawalHistoryApi();
  const prefix = 'enrollment.withdrawal_history';
  let heading: HTMLHeadingElement;
  const formatter = $derived(
    new Intl.DateTimeFormat($locale || 'vi', {
      timeZone: 'Asia/Ho_Chi_Minh',
      dateStyle: 'short',
      timeStyle: 'medium'
    })
  );

  function loadPage(page: number) {
    void api.load(courseId, organizationId, page);
  }

  onMount(() => {
    heading.focus();
    loadPage(1);
    return () => api.cancel();
  });
</script>

<section class="ui:bg-card ui:border-border min-w-0 space-y-4 rounded-xl border p-4 sm:p-6" aria-labelledby="withdrawal-history-heading" data-testid="withdrawal-history-panel">
  <Button type="button" variant="secondary" class="min-h-11 w-fit" onclick={onClose} testId="withdrawal-history-close">
    <ArrowLeftIcon aria-hidden="true" />
    {$t(`${prefix}.back`)}
  </Button>
  <div class="min-w-0 space-y-2">
    <h2 id="withdrawal-history-heading" bind:this={heading} tabindex="-1" class="text-lg font-semibold">
      {$t(`${prefix}.title`)}
    </h2>
    <p class="text-sm font-medium break-words">{courseTitle}</p>
    <p class="ui:text-muted-foreground text-sm">{$t(`${prefix}.description`)}</p>
  </div>

  <div class="ui:border-border min-w-0 rounded-lg border" aria-busy={api.loadState === 'loading'}>
    {#if api.loadState === 'loading'}
      <p role="status" class="ui:text-muted-foreground p-4 text-sm">{$t(`${prefix}.loading`)}</p>
    {:else if api.loadState === 'error'}
      <div class="space-y-3 p-4">
        <p role="alert" class="ui:text-destructive text-sm">{$t(`${prefix}.error`)}</p>
        <Button type="button" variant="outline" class="min-h-11" onclick={() => loadPage(api.page)}>
          {$t(`${prefix}.retry`)}
        </Button>
      </div>
    {:else if api.history}
      {#if api.history.items.length === 0}
        <p role="status" class="ui:text-muted-foreground p-4 text-sm">{$t(`${prefix}.empty`)}</p>
      {:else}
        <div class="ui:text-muted-foreground ui:bg-muted hidden grid-cols-[minmax(0,1fr)_minmax(0,0.65fr)_minmax(0,1fr)] gap-4 rounded-t-lg px-4 py-3 text-xs font-medium lg:grid" aria-hidden="true">
          <span>{$t('enrollment.employees')}</span>
          <span>{$t('enrollment.how_joined')}</span>
          <span>{$t(`${prefix}.withdrawn_at`)}</span>
        </div>
        <ul class="ui:divide-border divide-y">
          {#each api.history.items as record (record.id)}
            <li class="grid min-w-0 gap-1 px-4 py-3 text-sm lg:grid-cols-[minmax(0,1fr)_minmax(0,0.65fr)_minmax(0,1fr)] lg:items-center lg:gap-4" data-testid="withdrawal-history-row">
              <span class="min-w-0 font-medium break-words">{record.name}</span>
              <span class="ui:text-muted-foreground min-w-0 break-words">{$t(`enrollment.kind.${record.kind}`)}</span>
              <span class="ui:text-muted-foreground min-w-0 break-words">
                <span class="lg:sr-only">{$t(`${prefix}.withdrawn_at`)} </span>
                {#if record.revokedAt}
                  <time datetime={record.revokedAt}>{formatter.format(new Date(record.revokedAt))}</time>
                {:else}
                  {$t(`${prefix}.unknown_time`)}
                {/if}
              </span>
            </li>
          {/each}
        </ul>
      {/if}
    {/if}
  </div>

  {#if api.page > 1 || api.history?.hasMore}
    <div class="flex flex-wrap items-center justify-between gap-2" aria-label={$t(`${prefix}.pagination`)}>
      <Button type="button" variant="outline" class="min-h-11" disabled={api.page === 1 || api.loadState === 'loading'} onclick={() => loadPage(api.page - 1)}>
        {$t(`${prefix}.previous`)}
      </Button>
      <span class="ui:text-muted-foreground text-sm" aria-live="polite">{$t(`${prefix}.page`, { page: api.page })}</span>
      <Button type="button" variant="outline" class="min-h-11" disabled={!api.history?.hasMore || api.loadState === 'loading'} onclick={() => loadPage(api.page + 1)}>
        {$t(`${prefix}.next`)}
      </Button>
    </div>
  {/if}
</section>
