<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import * as Popover from '@cio/ui/base/popover';
  import { Button } from '@cio/ui/base/button';
  import { Spinner } from '@cio/ui/base/spinner';
  import BellIcon from '@lucide/svelte/icons/bell';
  import CheckCheckIcon from '@lucide/svelte/icons/check-check';

  import { t } from '$lib/utils/functions/translations';
  import { currentOrg } from '$lib/utils/store/org';

  import { notificationApi } from '../api/notification.svelte';
  import type { NotificationItem } from '../utils/types';
  import NotificationRow from './notification-row.svelte';

  const UNREAD_REFRESH_MS = 60_000;

  let open = $state(false);
  let loadedOrganization = $state('');

  const badge = $derived(notificationApi.unread > 99 ? '99+' : String(notificationApi.unread));

  function refreshWhenVisible() {
    if ($currentOrg.id && document.visibilityState === 'visible') void notificationApi.refreshUnread();
  }

  $effect(() => {
    const organizationId = $currentOrg.id;
    if (!organizationId || loadedOrganization === organizationId) return;

    loadedOrganization = organizationId;
    untrack(() => notificationApi.switchOrganization());
  });

  onMount(() => {
    const timer = setInterval(refreshWhenVisible, UNREAD_REFRESH_MS);
    document.addEventListener('visibilitychange', refreshWhenVisible);

    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  });

  function handleOpenChange(next: boolean) {
    open = next;
    if (next) void notificationApi.loadFirstPage();
  }

  function openItem(item: NotificationItem) {
    if (!item.readAt) void notificationApi.markRead([item.id]);
    open = false;
  }
</script>

<Popover.Root {open} onOpenChange={handleOpenChange}>
  <Popover.Trigger>
    {#snippet child({ props })}
      <Button
        {...props}
        variant="ghost"
        size="icon"
        class="relative shrink-0"
        data-testid="notification-bell"
        aria-label={notificationApi.unread
          ? $t('notification_center.open_unread', { count: notificationApi.unread })
          : $t('notification_center.open')}
      >
        <BellIcon class="size-5" />
        {#if notificationApi.unread > 0}
          <span
            class="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] leading-none font-semibold text-white"
            data-testid="notification-unread-badge"
          >
            {badge}
          </span>
        {/if}
      </Button>
    {/snippet}
  </Popover.Trigger>

  <Popover.Content align="end" class="w-[min(400px,calc(100vw-2rem))] p-0">
    <div class="ui:border-border flex items-center justify-between gap-2 border-b px-4 py-3">
      <p class="text-sm font-semibold">{$t('notification_center.title')}</p>
      <Button
        variant="ghost"
        size="sm"
        class="h-7 px-2 text-xs"
        disabled={notificationApi.unread === 0}
        onclick={() => notificationApi.markRead()}
        data-testid="notification-mark-all"
      >
        <CheckCheckIcon class="size-3.5" />
        {$t('notification_center.mark_all_read')}
      </Button>
    </div>

    <div class="max-h-[min(480px,70vh)] overflow-y-auto p-1.5">
      {#if notificationApi.isLoadingList && notificationApi.items.length === 0}
        <div class="flex justify-center py-10"><Spinner class="size-5" /></div>
      {:else if notificationApi.listFailed && notificationApi.items.length === 0}
        <div class="space-y-3 px-4 py-8 text-center">
          <p class="ui:text-muted-foreground text-sm">{$t('notification_center.load_error')}</p>
          <Button variant="outline" size="sm" onclick={() => notificationApi.loadFirstPage()}>
            {$t('notification_center.retry')}
          </Button>
        </div>
      {:else if notificationApi.items.length === 0}
        <div class="flex flex-col items-center gap-2 px-6 py-10 text-center" data-testid="notification-empty">
          <span class="ui:bg-muted flex size-10 items-center justify-center rounded-full">
            <BellIcon class="size-5" />
          </span>
          <p class="text-sm font-medium">{$t('notification_center.empty_title')}</p>
          <p class="ui:text-muted-foreground text-xs">{$t('notification_center.empty_description')}</p>
        </div>
      {:else}
        <div class="flex flex-col gap-0.5">
          {#each notificationApi.items as item (item.id)}
            <NotificationRow {item} onOpen={openItem} />
          {/each}
        </div>
        {#if notificationApi.hasMore}
          <div class="flex justify-center p-2">
            <Button
              variant="ghost"
              size="sm"
              disabled={notificationApi.isLoadingMore}
              onclick={() => notificationApi.loadMore()}
            >
              {#if notificationApi.isLoadingMore}<Spinner class="size-3.5" />{/if}
              {$t('notification_center.load_more')}
            </Button>
          </div>
        {/if}
      {/if}
    </div>
  </Popover.Content>
</Popover.Root>
