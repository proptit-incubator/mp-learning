<script lang="ts">
  import { Button } from '@cio/ui/base/button';
  import * as Sheet from '@cio/ui/base/sheet';

  import { t } from '$lib/utils/functions/translations';

  import type { OfficeColleague } from '../utils/types';
  import { officeApi } from '../api/office.svelte';
  import OfficeFeed from './office-feed.svelte';

  interface Props {
    open: boolean;
    colleagues: OfficeColleague[];
    floor: number;
    floorCount: number;
    /** The floor a colleague's seat is on, or null for the signed-in person, who has their own bay. */
    floorOf: (colleague: OfficeColleague) => number | null;
    onlineIds: ReadonlySet<string>;
    onOpenChange: (open: boolean) => void;
    onFloorChange: (floor: number) => void;
    /** Walks to a colleague's desk; left out where there is no office to walk, as on the 2D page. */
    onVisit?: (colleague: OfficeColleague) => void;
  }

  let { open, colleagues, floor, floorCount, floorOf, onlineIds, onOpenChange, onFloorChange, onVisit }: Props =
    $props();

  type Tab = 'feed' | 'people';
  let tab = $state<Tab>('feed');
  const unseenKudos = $derived(officeApi.feed?.unseenKudos ?? 0);

  const ranking = $derived([...colleagues].sort((a, b) => b.totalXp - a.totalXp || a.seat - b.seat));

  function initialOf(fullname: string): string {
    return fullname.trim().split(/\s+/).at(-1)?.charAt(0).toUpperCase() ?? '?';
  }
</script>

<Sheet.Root {open} {onOpenChange}>
  <Sheet.Content side="right" class="flex w-full flex-col gap-0 p-0 sm:max-w-md" data-testid="office-people">
    <Sheet.Header class="ui:border-border border-b px-5 py-4">
      <Sheet.Title>{$t('office.people.title')}</Sheet.Title>
      <Sheet.Description>
        {$t(tab === 'feed' ? 'office.people.feed_description' : 'office.people.description')}
      </Sheet.Description>
      <div class="mt-2 flex gap-1.5" role="tablist">
        {#each ['feed', 'people'] as const as option (option)}
          <Button
            size="sm"
            variant={tab === option ? 'default' : 'outline'}
            role="tab"
            aria-selected={tab === option}
            testId="office-people-tab-{option}"
            onclick={() => (tab = option)}
          >
            {$t(`office.people.tabs.${option}`)}
            {#if option === 'feed' && unseenKudos > 0}
              <span class="rounded-full bg-[#d82676] px-1.5 text-[0.68rem] leading-4 font-bold text-white"
                >{unseenKudos}</span
              >
            {/if}
          </Button>
        {/each}
      </div>
      {#if tab === 'people' && floorCount > 1}
        <div class="mt-2 flex flex-wrap items-center gap-1.5" role="group" aria-label={$t('office.people.floor_label')}>
          <span class="ui:text-muted-foreground mr-1 text-xs">{$t('office.people.floor_label')}</span>
          {#each Array.from({ length: floorCount }, (_, index) => index) as option (option)}
            <Button
              size="sm"
              variant={option === floor ? 'default' : 'outline'}
              aria-pressed={option === floor}
              testId="office-floor-{option + 1}"
              onclick={() => onFloorChange(option)}
            >
              {$t('office.people.floor', { floor: option + 1 })}
            </Button>
          {/each}
        </div>
      {/if}
    </Sheet.Header>

    {#if tab === 'feed'}
      <div class="min-h-0 flex-1">
        <OfficeFeed isActive={open && tab === 'feed'} />
      </div>
    {:else}
      <ol class="flex-1 overflow-y-auto px-3 py-2">
        {#each ranking as colleague, index (colleague.profileId)}
          {@const seatFloor = floorOf(colleague)}
          <li
            class="flex items-center gap-3 rounded-xl px-2 py-2.5 {colleague.isMe ? 'bg-[var(--brand-blue)]/8' : ''}"
            data-testid="office-person-{colleague.profileId}"
          >
            <span class="ui:text-muted-foreground w-6 flex-none text-center text-sm font-semibold tabular-nums">
              {index + 1}
            </span>
            <span
              class="flex size-9 flex-none items-center justify-center rounded-full bg-gradient-to-br from-[#1859f1] to-[#22a8e6] text-sm font-bold text-white"
              aria-hidden="true"
            >
              {initialOf(colleague.fullname)}
            </span>
            <div class="min-w-0 flex-1">
              <p class="ui:text-foreground flex items-center gap-1.5 truncate text-sm font-semibold">
                <span
                  class="size-2 flex-none rounded-full {onlineIds.has(colleague.profileId)
                    ? 'bg-emerald-500'
                    : 'bg-slate-300'}"
                  title={$t(onlineIds.has(colleague.profileId) ? 'office.people.online' : 'office.people.offline')}
                ></span>
                <span class="truncate">{colleague.fullname}</span>
                {#if colleague.isMe}
                  <span
                    class="rounded-full bg-[var(--brand-blue)] px-1.5 text-[0.65rem] leading-4 font-bold text-white"
                  >
                    {$t('office.people.you')}
                  </span>
                {/if}
              </p>
              <p class="ui:text-muted-foreground truncate text-xs">
                {$t('office.people.level', { level: colleague.level })} ·
                {$t(`office.ranks.${colleague.rankKey.toLowerCase()}`)} ·
                {$t('office.people.items', { count: colleague.items.length })}
                {#if seatFloor !== null && floorCount > 1}
                  · {$t('office.people.floor', { floor: seatFloor + 1 })}
                {/if}
              </p>
            </div>
            {#if !colleague.isMe && onVisit}
              <Button
                size="sm"
                variant="outline"
                testId="office-visit-{colleague.profileId}"
                onclick={() => onVisit(colleague)}
              >
                {$t('office.people.visit')}
              </Button>
            {/if}
          </li>
        {/each}
      </ol>
    {/if}
  </Sheet.Content>
</Sheet.Root>
