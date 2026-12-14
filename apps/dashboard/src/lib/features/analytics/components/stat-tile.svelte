<script lang="ts">
  import { Skeleton } from '@cio/ui/base/skeleton';
  import { cn } from '@cio/ui/tools';
  import type { Component } from 'svelte';

  type Tone = 'info' | 'success' | 'warning' | 'danger' | 'muted';

  interface Props {
    icon: Component;
    label: string;
    value: string | number;
    note?: string;
    tone?: Tone;
    loading?: boolean;
    onclick?: () => void;
    testId?: string;
  }

  let { icon: Icon, label, value, note, tone = 'info', loading = false, onclick, testId }: Props = $props();
</script>

<svelte:element
  this={onclick ? 'button' : 'div'}
  type={onclick ? 'button' : undefined}
  role={onclick ? undefined : 'group'}
  class={cn(
    'ui:bg-card ui:shadow-card flex flex-col gap-4 rounded-xl border p-4 text-left md:p-5',
    onclick && 'ui:hover:border-primary/40 transition-colors',
    tone === 'danger' && 'border-rose-300 dark:border-rose-500/40',
    tone === 'warning' && 'border-amber-300 dark:border-amber-500/40'
  )}
  {onclick}
  data-testid={testId}
>
  <div class="flex items-start justify-between gap-2">
    <p class="ui:text-muted-foreground text-xs leading-relaxed font-medium">{label}</p>
    <span class="stat-icon" data-tone={tone}><Icon class="custom size-4" /></span>
  </div>
  <div>
    {#if loading}
      <Skeleton class="mb-2 h-8 w-16" />
      <Skeleton class="mt-2 h-3 w-full" />
    {:else}
      <p
        class={cn(
          'text-[28px] leading-none font-semibold tracking-tight tabular-nums',
          tone === 'danger' && 'ui:text-danger-foreground',
          tone === 'warning' && 'ui:text-warning-foreground'
        )}
      >
        {value}
      </p>
      {#if note}<p class="ui:text-muted-foreground mt-2 text-[11px] leading-relaxed">{note}</p>{/if}
    {/if}
  </div>
</svelte:element>

<style>
  .stat-icon {
    display: grid;
    width: 2rem;
    height: 2rem;
    flex-shrink: 0;
    place-items: center;
    border-radius: 0.6rem;
    background: var(--info-soft);
    color: var(--info-foreground);
  }
  .stat-icon[data-tone='success'] {
    background: var(--success-soft);
    color: var(--success-foreground);
  }
  .stat-icon[data-tone='warning'] {
    background: var(--warning-soft);
    color: var(--warning-foreground);
  }
  .stat-icon[data-tone='danger'] {
    background: var(--danger-soft);
    color: var(--danger-foreground);
  }
  .stat-icon[data-tone='muted'] {
    background: var(--muted);
    color: var(--muted-foreground);
  }
</style>
