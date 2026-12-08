<script lang="ts">
  import * as Avatar from '@cio/ui/base/avatar';
  import BellIcon from '@lucide/svelte/icons/bell';
  import BookOpenIcon from '@lucide/svelte/icons/book-open';
  import CalendarClockIcon from '@lucide/svelte/icons/calendar-clock';
  import ClipboardCheckIcon from '@lucide/svelte/icons/clipboard-check';
  import AwardIcon from '@lucide/svelte/icons/award';
  import MapIcon from '@lucide/svelte/icons/map';
  import VideoIcon from '@lucide/svelte/icons/video';

  import { calDateDiff } from '$lib/utils/functions/date';
  import { locale, supportedLocale, t } from '$lib/utils/functions/translations';

  import { notificationHref, notificationMessage } from '../utils/notification-utils';
  import type { NotificationItem } from '../utils/types';

  interface Props {
    item: NotificationItem;
    onOpen: (item: NotificationItem) => void;
  }

  let { item, onOpen }: Props = $props();

  const ICONS = {
    COURSE_ASSIGNED: BookOpenIcon,
    ASSIGNMENT_DUE: CalendarClockIcon,
    RECERTIFICATION_DUE: CalendarClockIcon,
    EXERCISE_PUBLISHED: ClipboardCheckIcon,
    SUBMISSION_GRADED: ClipboardCheckIcon,
    SUBMISSION_RECEIVED: ClipboardCheckIcon,
    COURSE_COMPLETED: AwardIcon,
    LIVE_SESSION_REMINDER: VideoIcon,
    LIVE_SESSION_UPDATED: VideoIcon,
    PATH_ASSIGNED: MapIcon
  } as const;

  const href = $derived(notificationHref(item));
  const message = $derived(
    notificationMessage(item, supportedLocale($locale), {
      someone: $t('notification_center.someone'),
      aCourse: $t('notification_center.a_course'),
      anItem: $t('notification_center.an_item')
    })
  );
  const isUnread = $derived(!item.readAt);
  const showActor = $derived(
    item.type === 'NEWSFEED_POST' || item.type === 'NEWSFEED_COMMENT' || item.type === 'SUBMISSION_RECEIVED'
  );
  const Icon = $derived(ICONS[item.type as keyof typeof ICONS] ?? BellIcon);
  const overdue = $derived(item.type === 'ASSIGNMENT_DUE' && (item.data.daysUntilDue ?? 0) <= 0);
</script>

<a
  href={href ?? undefined}
  class="ui:hover:bg-muted/60 flex items-start gap-3 rounded-md px-3 py-2.5 text-left transition-colors {isUnread
    ? 'ui:bg-primary/5'
    : ''}"
  data-testid="notification-row"
  data-unread={isUnread}
  onclick={() => onOpen(item)}
>
  {#if showActor}
    <Avatar.Root class="size-8 shrink-0">
      {#if item.actorAvatarUrl}<Avatar.Image src={item.actorAvatarUrl} alt={item.actorName ?? ''} />{/if}
      <Avatar.Fallback class="text-xs font-medium">{(item.actorName ?? '?').slice(0, 1).toUpperCase()}</Avatar.Fallback>
    </Avatar.Root>
  {:else}
    <span
      class="flex size-8 shrink-0 items-center justify-center rounded-full {overdue
        ? 'bg-red-100 text-red-600 dark:bg-red-950 dark:text-red-300'
        : 'ui:bg-primary/10 ui:text-primary'}"
    >
      <Icon class="custom size-4" />
    </span>
  {/if}

  <span class="min-w-0 flex-1">
    <span class="ui:text-foreground line-clamp-3 text-sm leading-snug" class:font-medium={isUnread}>
      {$t(message.key, message.params)}
    </span>
    <span class="ui:text-muted-foreground mt-0.5 block text-xs">{calDateDiff(item.createdAt)}</span>
  </span>

  {#if isUnread}
    <span class="ui:bg-primary mt-1.5 size-2 shrink-0 rounded-full" aria-hidden="true"></span>
  {/if}
</a>
