<script lang="ts">
  import * as Command from '@cio/ui/base/command';
  import type { Component } from 'svelte';
  import type { SearchResultItem } from '../utils/types';

  interface Props {
    heading: string;
    items: SearchResultItem[];
    fallbackIcon: Component;
    onSelect: (item: SearchResultItem) => void;
  }

  let { heading, items, fallbackIcon, onSelect }: Props = $props();
</script>

{#if items.length > 0}
  <Command.Group {heading}>
    {#each items as item (item.kind + item.id)}
      {@const Icon = item.icon ?? fallbackIcon}
      <Command.Item
        value={`${item.kind}:${item.id}`}
        class={item.kind === 'quick-reference' ? 'min-h-11' : undefined}
        onSelect={() => onSelect(item)}
      >
        <Icon class="size-4" aria-hidden="true" />
        <div class="min-w-0 flex-1">
          <div class={item.kind === 'quick-reference' ? 'break-words font-medium' : 'truncate font-medium'}>{item.title}</div>
          {#if item.subtitle}
            <div class="ui:text-muted-foreground text-xs" class:truncate={item.kind !== 'quick-reference'} class:break-words={item.kind === 'quick-reference'}>{item.subtitle}</div>
          {/if}
        </div>
      </Command.Item>
    {/each}
  </Command.Group>
{/if}
