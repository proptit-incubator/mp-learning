<script lang="ts">
  import MessageSquareIcon from '@lucide/svelte/icons/message-square';
  import TrashIcon from '@lucide/svelte/icons/trash-2';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import { cn } from '@cio/ui/tools';
  import { selectedLocale, t } from '$lib/utils/functions/translations';
  import type { ChatSessionItem } from './utils/types';
  import { isDefaultConversationTitle } from './utils/conversation-title';

  interface Props {
    heading: string;
    sessions: ChatSessionItem[];
    activeSessionId?: string | null;
    loading?: boolean;
    class?: string;
    onSelect: (session: ChatSessionItem) => void;
    onDelete?: (session: ChatSessionItem) => void;
  }

  let {
    heading,
    sessions,
    activeSessionId = null,
    loading = false,
    class: className = '',
    onSelect,
    onDelete
  }: Props = $props();

  function formatUpdatedAt(value: string, locale: string): string {
    return new Date(value).toLocaleDateString(locale);
  }
</script>

<aside
  class={cn('ui:border-border ui:bg-sidebar flex min-h-0 flex-col border-e', className)}
  data-testid="ai-chat-sessions"
>
  <div class="px-3 py-2.5">
    <p class="ui:text-muted-foreground truncate text-xs font-semibold">{heading}</p>
  </div>

  <div class="min-h-0 flex-1 overflow-y-auto px-1.5 pb-2">
    {#if loading && sessions.length === 0}
      {#each [0, 1, 2] as index (index)}
        <Skeleton class="mx-1.5 my-1 h-10 rounded-lg" />
      {/each}
    {:else if sessions.length === 0}
      <p class="ui:text-muted-foreground px-2 py-6 text-center text-xs">{$t('ai_assistant.no_conversations')}</p>
    {:else}
      {#each sessions as session (session.id)}
        <div
          class="group flex items-center gap-1 rounded-lg transition-colors {session.id === activeSessionId
            ? 'ui:bg-sidebar-active ui:text-sidebar-active-foreground'
            : 'ui:hover:bg-sidebar-accent'}"
        >
          <button
            type="button"
            onclick={() => onSelect(session)}
            class="flex min-w-0 flex-1 items-start gap-2 px-2 py-2 text-left"
            aria-current={session.id === activeSessionId ? 'true' : undefined}
          >
            <MessageSquareIcon size={14} class="custom mt-0.5 shrink-0 opacity-60" />
            <span class="min-w-0">
              <span class="block truncate text-xs font-medium"
                >{isDefaultConversationTitle(session.title) ? $t('ai_assistant.untitled') : session.title}</span
              >
              <span class="ui:text-muted-foreground block truncate text-[10px]">
                {session.subtitle ? `${session.subtitle} · ` : ''}{formatUpdatedAt(session.updatedAt, $selectedLocale)}
              </span>
            </span>
          </button>
          {#if onDelete}
            <button
              type="button"
              onclick={() => onDelete(session)}
              aria-label={$t('ai_assistant.sessions.delete')}
              title={$t('ai_assistant.sessions.delete')}
              class="ui:text-muted-foreground ui:hover:text-destructive me-1 shrink-0 rounded p-1 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
            >
              <TrashIcon size={12} />
            </button>
          {/if}
        </div>
      {/each}
    {/if}
  </div>
</aside>
