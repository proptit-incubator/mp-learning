<script lang="ts">
  import ArchiveRestoreIcon from '@lucide/svelte/icons/archive-restore';
  import PaletteIcon from '@lucide/svelte/icons/palette';
  import PlusIcon from '@lucide/svelte/icons/plus';
  import Redo2Icon from '@lucide/svelte/icons/redo-2';
  import RotateCwIcon from '@lucide/svelte/icons/rotate-cw';
  import Trash2Icon from '@lucide/svelte/icons/trash-2';
  import Undo2Icon from '@lucide/svelte/icons/undo-2';
  import { Button } from '@cio/ui/base/button';

  import { snackbar } from '$features/ui/snackbar/store';
  import { t } from '$lib/utils/functions/translations';

  import type { OfficeEditor } from '../store/editor.svelte';
  import { itemNameKey } from '../utils/office-utils';
  import type { OfficeInventoryItem } from '../utils/types';
  import ItemThumb from './item-thumb.svelte';

  interface Props {
    editor: OfficeEditor;
    inventory: OfficeInventoryItem[];
    slotLimit: number;
    isSaving: boolean;
    canDrag: boolean;
    onSave: () => void;
    onCancel: () => void;
    onOpenShop: () => void;
  }

  let { editor, inventory, slotLimit, isSaving, canDrag, onSave, onCancel, onOpenShop }: Props = $props();

  const selectedItem = $derived(inventory.find((item) => item.id === editor.selectedId) ?? null);

  function place(item: OfficeInventoryItem) {
    if (editor.place(item)) return;

    snackbar.error(editor.isFull ? 'office.editor.errors.slots_full' : 'office.editor.errors.zone_full');
  }

  function rotate(inventoryId: string) {
    if (!editor.rotate(inventoryId)) snackbar.error('office.editor.errors.cannot_rotate');
  }
</script>

<aside
  class="ui:border-border ui:bg-card flex max-h-full w-full flex-col overflow-hidden rounded-2xl border shadow-lg"
  aria-label={$t('office.editor.title')}
  data-testid="office-editor"
>
  <header class="ui:border-border border-b px-4 py-3">
    <div class="flex items-center justify-between gap-2">
      <h2 class="ui:text-foreground text-sm font-semibold">{$t('office.editor.title')}</h2>
      <span
        class="ui:bg-muted ui:text-muted-foreground rounded-full px-2 py-0.5 text-xs font-medium tabular-nums"
        data-testid="office-editor-slots"
      >
        {$t('office.editor.slots', { used: editor.placements.length, total: slotLimit })}
      </span>
    </div>
    <p class="ui:text-muted-foreground mt-1 text-xs leading-4">
      {$t(canDrag ? 'office.editor.help_drag' : 'office.editor.help_list')}
    </p>
    <div class="mt-2.5 flex items-center gap-1.5">
      <Button
        size="icon-sm"
        variant="secondary"
        disabled={!editor.canUndo}
        aria-label={$t('office.editor.undo')}
        onclick={() => editor.undo()}
      >
        <Undo2Icon class="size-4" />
      </Button>
      <Button
        size="icon-sm"
        variant="secondary"
        disabled={!editor.canRedo}
        aria-label={$t('office.editor.redo')}
        onclick={() => editor.redo()}
      >
        <Redo2Icon class="size-4" />
      </Button>
      <Button
        size="sm"
        variant="ghost"
        class="ml-auto"
        disabled={!editor.placements.length}
        onclick={() => editor.clear()}
      >
        <Trash2Icon class="size-4" />
        {$t('office.editor.clear')}
      </Button>
    </div>
  </header>

  {#if selectedItem && editor.selected}
    <div class="ui:border-border border-b bg-[color-mix(in_srgb,var(--brand-blue)_7%,transparent)] px-4 py-2.5">
      <p class="ui:text-foreground truncate text-xs font-semibold">{$t(itemNameKey(selectedItem.key))}</p>
      <div class="mt-1.5 flex flex-wrap gap-1.5">
        {#if selectedItem.zone !== 'wall'}
          <Button size="sm" variant="outline" testId="office-editor-rotate" onclick={() => rotate(selectedItem.id)}>
            <RotateCwIcon class="size-4" />
            {$t('office.editor.rotate')}
          </Button>
        {/if}
        {#if selectedItem.variants.length > 1}
          <Button size="sm" variant="outline" onclick={() => editor.cycleVariant(selectedItem.id)}>
            <PaletteIcon class="size-4" />
            {$t('office.editor.recolor')}
          </Button>
        {/if}
        <Button size="sm" variant="outline" testId="office-editor-store" onclick={() => editor.store(selectedItem.id)}>
          <ArchiveRestoreIcon class="size-4" />
          {$t('office.editor.store')}
        </Button>
      </div>
    </div>
  {/if}

  <div class="min-h-0 flex-1 overflow-y-auto p-3">
    {#if !inventory.length}
      <div class="px-2 py-6 text-center">
        <p class="ui:text-foreground text-sm font-medium">{$t('office.editor.empty_title')}</p>
        <p class="ui:text-muted-foreground mt-1 text-xs">{$t('office.editor.empty_description')}</p>
        <Button size="sm" class="mt-3" onclick={onOpenShop}>{$t('office.actions.shop')}</Button>
      </div>
    {:else}
      <ul class="grid grid-cols-2 gap-2">
        {#each inventory as item (item.id)}
          {@const isPlaced = editor.isPlaced(item.id)}
          {@const placement = editor.placements.find((candidate) => candidate.inventoryId === item.id)}
          <li
            class="ui:bg-card relative rounded-xl border p-2 {editor.selectedId === item.id
              ? 'border-[var(--brand-blue)] ring-1 ring-[var(--brand-blue)]'
              : 'ui:border-border'}"
            data-testid="office-inventory-item-{item.key}"
            data-placed={isPlaced ? 'true' : 'false'}
          >
            {#if item.isNew}
              <span
                class="absolute top-1.5 right-1.5 z-10 rounded-full bg-[#d82676] px-1.5 py-0.5 text-[0.6rem] font-bold text-white"
              >
                {$t('office.editor.new')}
              </span>
            {/if}
            <ItemThumb
              assetKey={item.assetKey}
              zone={item.zone}
              rarity={item.rarity}
              variant={placement?.variant ?? item.variants[0]}
            />
            <p class="ui:text-foreground mt-1.5 line-clamp-1 text-xs font-semibold">{$t(itemNameKey(item.key))}</p>
            <p class="ui:text-muted-foreground text-[0.68rem]">{$t(`office.zones.${item.zone}`)}</p>
            {#if isPlaced}
              <Button
                size="sm"
                variant="outline"
                class="mt-1.5 h-7 w-full text-xs"
                aria-pressed={editor.selectedId === item.id}
                onclick={() => (editor.selectedId = editor.selectedId === item.id ? null : item.id)}
              >
                {$t('office.editor.placed')}
              </Button>
            {:else}
              <Button
                size="sm"
                class="mt-1.5 h-7 w-full text-xs"
                testId="office-inventory-place-{item.key}"
                onclick={() => place(item)}
              >
                <PlusIcon class="size-3.5" />
                {$t('office.editor.place')}
              </Button>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
  </div>

  <footer class="ui:border-border flex items-center justify-end gap-2 border-t px-4 py-3">
    <Button size="sm" variant="outline" testId="office-editor-cancel" onclick={onCancel}>
      {$t(editor.isDirty ? 'office.common.cancel' : 'office.common.close')}
    </Button>
    <Button
      size="sm"
      testId="office-editor-save"
      loading={isSaving}
      disabled={!editor.isDirty || isSaving}
      onclick={onSave}
    >
      {$t('office.editor.save')}
    </Button>
  </footer>
</aside>
