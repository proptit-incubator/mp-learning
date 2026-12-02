<script lang="ts">
  import { untrack } from 'svelte';
  import GraduationCapIcon from '@lucide/svelte/icons/graduation-cap';
  import HeadsetIcon from '@lucide/svelte/icons/headset';
  import SparklesIcon from '@lucide/svelte/icons/sparkles';
  import TargetIcon from '@lucide/svelte/icons/target';

  import { Skeleton } from '@cio/ui/base/skeleton';
  import { Switch } from '@cio/ui/base/switch';
  import { OFFICE_KUDOS_EMOJIS, type OfficeKudosEmoji } from '@cio/utils/functions/office-feed';

  import { t } from '$lib/utils/functions/translations';

  import { officeApi } from '../api/office.svelte';
  import type { OfficeFeedItem } from '../utils/types';

  interface Props {
    /** Loads the feed and marks received kudos as seen while true. */
    isActive: boolean;
  }

  let { isActive }: Props = $props();

  const KUDOS_GLYPHS: Record<OfficeKudosEmoji, string> = { clap: '👏', fire: '🔥', heart: '❤️', star: '⭐' };
  const KIND_ICONS = {
    COURSE_COMPLETED: GraduationCapIcon,
    PRACTICE_PASSED: HeadsetIcon,
    DAILY_PLAN_COMPLETED: TargetIcon,
    LEVEL_UP: SparklesIcon
  } as const;

  const feed = $derived(officeApi.feed);

  $effect(() => {
    if (!isActive) return;

    untrack(() => {
      void officeApi.loadFeed().then(() => {
        if (officeApi.feed?.unseenKudos) void officeApi.markKudosSeen();
      });
    });
  });

  function relativeTime(at: string): string {
    const minutes = Math.max(0, Math.round((Date.now() - Date.parse(at)) / 60_000));
    if (minutes < 60) return $t('office.feed.minutes_ago', { count: Math.max(1, minutes) });

    const hours = Math.round(minutes / 60);
    if (hours < 24) return $t('office.feed.hours_ago', { count: hours });

    return $t('office.feed.days_ago', { count: Math.round(hours / 24) });
  }

  function initialOf(fullname: string): string {
    return fullname.trim().split(/\s+/).at(-1)?.charAt(0).toUpperCase() ?? '?';
  }

  function toggleKudos(item: OfficeFeedItem, emoji: OfficeKudosEmoji) {
    void (item.kudos.mine === emoji ? officeApi.takeBackKudos(item.key) : officeApi.giveKudos(item.key, emoji));
  }
</script>

<div class="flex h-full flex-col" data-testid="office-feed">
  {#if !feed}
    <div class="space-y-3 px-5 py-4" aria-busy="true">
      <Skeleton class="h-20 rounded-2xl" />
      <Skeleton class="h-20 rounded-2xl" />
    </div>
  {:else}
    <label class="ui:border-border flex items-center justify-between gap-3 border-b px-5 py-3 text-sm">
      <span class="ui:text-muted-foreground">{$t('office.feed.share')}</span>
      <Switch
        checked={feed.shareActivity}
        onCheckedChange={(checked) => officeApi.setShareActivity(checked)}
        data-testid="office-feed-share"
      />
    </label>

    {#if !feed.items.length}
      <p class="ui:text-muted-foreground px-5 py-10 text-center text-sm">{$t('office.feed.empty')}</p>
    {:else}
      <ol class="flex-1 space-y-2 overflow-y-auto px-3 py-3">
        {#each feed.items as item (item.key)}
          {@const Icon = KIND_ICONS[item.kind as keyof typeof KIND_ICONS] ?? SparklesIcon}
          <li
            class="ui:border-border rounded-2xl border px-3 py-3"
            data-testid="office-feed-item"
            data-kind={item.kind}
          >
            <div class="flex items-start gap-3">
              <span
                class="relative flex size-9 flex-none items-center justify-center rounded-full bg-gradient-to-br from-[#1859f1] to-[#22a8e6] text-sm font-bold text-white"
                aria-hidden="true"
              >
                {initialOf(item.fullname)}
                <span
                  class="absolute -right-1 -bottom-1 flex size-5 items-center justify-center rounded-full bg-amber-400 text-amber-950"
                >
                  <Icon class="custom size-3" />
                </span>
              </span>
              <div class="min-w-0 flex-1">
                <p class="ui:text-foreground text-sm">
                  {$t(`office.feed.kinds.${item.kind.toLowerCase()}`, {
                    name: item.isMine ? $t('office.feed.you') : item.fullname,
                    detail: item.detail ?? ''
                  })}
                </p>
                <p class="ui:text-muted-foreground mt-0.5 text-xs">{relativeTime(item.at)}</p>
              </div>
            </div>

            <div class="mt-2 flex flex-wrap items-center gap-1.5 pl-12">
              {#if item.isMine}
                {#if item.kudos.total}
                  <span class="ui:text-muted-foreground text-xs" data-testid="office-feed-received">
                    {OFFICE_KUDOS_EMOJIS.filter((emoji) => item.kudos.byEmoji[emoji])
                      .map((emoji) => `${KUDOS_GLYPHS[emoji]} ${item.kudos.byEmoji[emoji]}`)
                      .join('  ')}
                    · {$t('office.feed.from', { names: item.kudos.from.join(', ') })}
                  </span>
                {/if}
              {:else}
                {#each OFFICE_KUDOS_EMOJIS as emoji (emoji)}
                  <button
                    type="button"
                    class="office-kudos"
                    class:is-mine={item.kudos.mine === emoji}
                    aria-pressed={item.kudos.mine === emoji}
                    aria-label={$t(`office.feed.kudos.${emoji}`)}
                    title={$t(`office.feed.kudos.${emoji}`)}
                    data-testid="office-kudos-{emoji}"
                    onclick={() => toggleKudos(item, emoji)}
                  >
                    {KUDOS_GLYPHS[emoji]}
                    {#if item.kudos.byEmoji[emoji]}<span class="tabular-nums">{item.kudos.byEmoji[emoji]}</span>{/if}
                  </button>
                {/each}
              {/if}
            </div>
          </li>
        {/each}
      </ol>
    {/if}
    <p class="ui:text-muted-foreground border-t px-5 py-2 text-[0.7rem]">{$t('office.feed.note')}</p>
  {/if}
</div>

<style>
  .office-kudos {
    display: inline-flex;
    align-items: center;
    gap: 0.2rem;
    border-radius: 999px;
    border: 1px solid var(--border, #e5e7eb);
    padding: 0.15rem 0.55rem;
    font-size: 0.85rem;
    transition:
      border-color 140ms ease,
      background-color 140ms ease,
      transform 140ms ease;
  }

  .office-kudos:hover {
    border-color: var(--brand-blue, #1859f1);
    transform: translateY(-1px);
  }

  .office-kudos.is-mine {
    border-color: var(--brand-blue, #1859f1);
    background: color-mix(in srgb, var(--brand-blue, #1859f1) 10%, transparent);
  }

  .office-kudos span {
    font-size: 0.75rem;
    color: var(--muted-foreground, #64748b);
  }
</style>
