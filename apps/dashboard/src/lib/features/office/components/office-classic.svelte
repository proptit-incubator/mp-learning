<script lang="ts">
  import type { Snippet } from 'svelte';
  import ArchiveIcon from '@lucide/svelte/icons/archive';
  import AwardIcon from '@lucide/svelte/icons/award';
  import BotIcon from '@lucide/svelte/icons/bot';
  import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
  import HeadsetIcon from '@lucide/svelte/icons/headset';
  import LibraryBigIcon from '@lucide/svelte/icons/library-big';
  import MonitorPlayIcon from '@lucide/svelte/icons/monitor-play';
  import PinIcon from '@lucide/svelte/icons/pin';
  import {
    OFFICE_ZONE_KEYS,
    placementRect,
    type OfficePlacement,
    type OfficeTemplate
  } from '@cio/utils/functions/office-workspace';

  import { t } from '$lib/utils/functions/translations';

  import {
    OFFICE_CLASSIC_HOTSPOTS,
    hotspotHasIndicator,
    itemNameKey,
    toPlaceable,
    type OfficeClassicHotspot
  } from '../utils/office-utils';
  import type { OfficeIndicators, OfficeInventoryItem } from '../utils/types';
  import ItemThumb from './item-thumb.svelte';

  interface Props {
    template: OfficeTemplate;
    placements: OfficePlacement[];
    inventory: OfficeInventoryItem[];
    indicators: OfficeIndicators | null;
    isEditing: boolean;
    selectedId: string | null;
    onSelect: (inventoryId: string | null) => void;
    onHotspot: (hotspot: OfficeClassicHotspot) => void;
    /** Shown under the list of areas, where the column has room to spare. */
    areasFooter?: Snippet;
  }

  let { template, placements, inventory, indicators, isEditing, selectedId, onSelect, onHotspot, areasFooter }: Props =
    $props();

  const HOTSPOT_ICONS = {
    monitor: MonitorPlayIcon,
    headset: HeadsetIcon,
    pinboard: PinIcon,
    bookshelf: LibraryBigIcon,
    trophyShelf: AwardIcon,
    buddy: BotIcon,
    drawer: ArchiveIcon
  };

  const itemsById = $derived(new Map(inventory.map((item) => [item.id, item])));
  const boards = $derived(
    OFFICE_ZONE_KEYS.map((zoneKey) => ({
      zoneKey,
      zone: template.zones[zoneKey],
      placed: placements
        .filter((placement) => placement.zone === zoneKey && itemsById.has(placement.inventoryId))
        .map((placement) => {
          const item = itemsById.get(placement.inventoryId)!;

          return { placement, item, rect: placementRect(placement, toPlaceable(item)) };
        })
    }))
  );
</script>

<div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]" data-testid="office-classic">
  <section aria-labelledby="office-classic-areas">
    <h2 id="office-classic-areas" class="ui:text-foreground text-sm font-semibold">
      {$t('office.classic.areas_title')}
    </h2>
    <ul class="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
      {#each OFFICE_CLASSIC_HOTSPOTS as hotspot (hotspot.key)}
        {@const Icon = HOTSPOT_ICONS[hotspot.key]}
        {@const hasIndicator = hotspotHasIndicator(hotspot.key, indicators)}
        <li>
          <button
            type="button"
            class="ui:border-border ui:bg-card ui:hover:border-primary flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition-colors"
            data-testid="office-classic-hotspot-{hotspot.key}"
            data-indicator={hasIndicator ? 'true' : 'false'}
            onclick={() => onHotspot(hotspot)}
          >
            <span
              class="relative flex size-10 flex-none items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--brand-blue)_10%,transparent)] text-[var(--brand-blue)]"
            >
              <Icon class="size-5" strokeWidth={1.75} aria-hidden="true" />
              {#if hasIndicator}
                <span class="absolute -top-0.5 -right-0.5 size-2.5 rounded-full border-2 border-white bg-[#d82676]"
                ></span>
              {/if}
            </span>
            <span class="min-w-0 flex-1">
              <span class="ui:text-foreground block text-sm font-semibold">{$t(hotspot.labelKey)}</span>
              <span class="ui:text-muted-foreground block truncate text-xs">{$t(hotspot.hintKey)}</span>
              {#if hasIndicator}
                <span class="sr-only">{$t('office.hotspots.has_update')}</span>
              {/if}
            </span>
            <ChevronRightIcon class="ui:text-muted-foreground size-4 flex-none" aria-hidden="true" />
          </button>
        </li>
      {/each}
    </ul>
    {#if areasFooter}
      <div class="mt-4">{@render areasFooter()}</div>
    {/if}
  </section>

  <section aria-labelledby="office-classic-desk">
    <h2 id="office-classic-desk" class="ui:text-foreground text-sm font-semibold">{$t('office.classic.desk_title')}</h2>
    <p class="ui:text-muted-foreground mt-0.5 text-xs">{$t('office.classic.desk_description')}</p>

    <div class="mt-2 space-y-3">
      {#each boards as board (board.zoneKey)}
        <div class="ui:border-border ui:bg-card rounded-2xl border p-3">
          <div class="flex items-center justify-between">
            <h3 class="ui:text-foreground text-xs font-semibold">{$t(`office.zones.${board.zoneKey}`)}</h3>
            <span class="ui:text-muted-foreground text-xs tabular-nums">
              {$t('office.classic.zone_count', { count: board.placed.length })}
            </span>
          </div>
          <div
            class="office-board mt-2"
            style="--columns: {board.zone.columns}; --rows: {board.zone.rows};"
            data-testid="office-classic-board-{board.zoneKey}"
          >
            {#each board.zone.reserved as slot (slot.slot)}
              <div
                class="office-board-reserved"
                style="grid-column: {slot.x + 1} / span {slot.width}; grid-row: {slot.y + 1} / span {slot.depth};"
                title={$t('office.classic.reserved')}
              ></div>
            {/each}
            {#each board.placed as entry (entry.placement.inventoryId)}
              <button
                type="button"
                class="office-board-item"
                class:is-selected={selectedId === entry.placement.inventoryId}
                style="grid-column: {entry.rect.x + 1} / span {entry.rect.width}; grid-row: {entry.rect.y +
                  1} / span {entry.rect.depth};"
                disabled={!isEditing}
                aria-pressed={selectedId === entry.placement.inventoryId}
                aria-label={$t(itemNameKey(entry.item.key))}
                data-testid="office-classic-placed-{entry.item.key}"
                onclick={() =>
                  onSelect(selectedId === entry.placement.inventoryId ? null : entry.placement.inventoryId)}
              >
                <ItemThumb
                  class="h-full w-full rounded-md!"
                  assetKey={entry.item.assetKey}
                  zone={entry.item.zone}
                  rarity={entry.item.rarity}
                  variant={entry.placement.variant}
                />
              </button>
            {/each}
          </div>
        </div>
      {/each}
    </div>
  </section>
</div>

<style>
  .office-board {
    display: grid;
    grid-template-columns: repeat(var(--columns), minmax(0, 1fr));
    grid-template-rows: repeat(var(--rows), minmax(0, 1fr));
    aspect-ratio: var(--columns) / var(--rows);
    gap: 2px;
    border-radius: 0.75rem;
    padding: 4px;
    background-color: color-mix(in srgb, var(--brand-blue, #1859f1) 5%, transparent);
    background-image:
      linear-gradient(to right, color-mix(in srgb, var(--brand-blue, #1859f1) 12%, transparent) 1px, transparent 1px),
      linear-gradient(to bottom, color-mix(in srgb, var(--brand-blue, #1859f1) 12%, transparent) 1px, transparent 1px);
    background-size: calc(100% / var(--columns)) calc(100% / var(--rows));
  }

  .office-board-reserved {
    border-radius: 0.4rem;
    background: repeating-linear-gradient(
      45deg,
      color-mix(in srgb, var(--brand-navy, #1e2b4e) 10%, transparent) 0 4px,
      transparent 4px 8px
    );
  }

  .office-board-item {
    min-width: 0;
    min-height: 0;
    overflow: hidden;
    border-radius: 0.4rem;
    outline: 2px solid transparent;
    outline-offset: 1px;
  }

  .office-board-item:not(:disabled) {
    cursor: pointer;
  }

  .office-board-item.is-selected,
  .office-board-item:focus-visible {
    outline-color: var(--brand-blue, #1859f1);
  }

  .office-board-item :global(.aspect-square) {
    aspect-ratio: auto;
  }
</style>
