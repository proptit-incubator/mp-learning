<script lang="ts">
  import { untrack } from 'svelte';
  import AwardIcon from '@lucide/svelte/icons/award';
  import CheckIcon from '@lucide/svelte/icons/check';
  import CoinsIcon from '@lucide/svelte/icons/coins';
  import LockIcon from '@lucide/svelte/icons/lock';
  import TrophyIcon from '@lucide/svelte/icons/trophy';
  import { Button } from '@cio/ui/base/button';
  import * as Dialog from '@cio/ui/base/dialog';
  import * as Sheet from '@cio/ui/base/sheet';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import { Empty } from '@cio/ui/custom/empty';

  import { t } from '$lib/utils/functions/translations';

  import { officeApi } from '../api/office.svelte';
  import { OFFICE_RARITY_STYLES, itemNameKey } from '../utils/office-utils';
  import type { OfficeShopItem } from '../utils/types';
  import ItemThumb from './item-thumb.svelte';

  interface Props {
    open: boolean;
    coinBalance: number;
    onOpenChange: (open: boolean) => void;
    onPurchased: (itemKey: string) => void;
  }

  let { open, coinBalance, onOpenChange, onPurchased }: Props = $props();

  const FILTERS = ['all', 'desk', 'wall', 'floor', 'owned'] as const;

  let filter = $state<(typeof FILTERS)[number]>('all');
  let pending = $state<{ item: OfficeShopItem; idempotencyKey: string } | null>(null);

  const visibleItems = $derived(
    (officeApi.shop ?? []).filter((item) => {
      if (filter === 'all') return true;
      if (filter === 'owned') return item.state === 'OWNED';

      return item.zone === filter;
    })
  );

  $effect(() => {
    if (open) untrack(() => void officeApi.loadShop());
  });

  function askToBuy(item: OfficeShopItem) {
    pending = { item, idempotencyKey: crypto.randomUUID() };
  }

  async function confirmPurchase() {
    if (!pending) return;

    const { item, idempotencyKey } = pending;
    const isBought = await officeApi.purchase(item.key, idempotencyKey);
    if (!isBought) return;

    pending = null;
    onPurchased(item.key);
  }

  function handleConfirmOpenChange(isOpen: boolean) {
    if (!isOpen) pending = null;
  }
</script>

<Sheet.Root {open} {onOpenChange}>
  <Sheet.Content side="right" class="flex w-full flex-col gap-0 p-0 sm:max-w-xl">
    <Sheet.Header class="ui:border-border border-b px-5 py-4">
      <div class="flex items-start justify-between gap-3 pr-8">
        <div>
          <Sheet.Title>{$t('office.shop.title')}</Sheet.Title>
          <Sheet.Description>{$t('office.shop.description')}</Sheet.Description>
        </div>
        <span
          class="flex flex-none items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-sm font-semibold text-amber-800 tabular-nums"
        >
          <CoinsIcon class="size-4" aria-hidden="true" />
          {coinBalance.toLocaleString('vi-VN')}
        </span>
      </div>

      <div class="mt-3 flex flex-wrap gap-1.5" role="group" aria-label={$t('office.shop.filter_label')}>
        {#each FILTERS as option (option)}
          <button
            type="button"
            class="rounded-full px-3 py-1 text-sm font-medium transition-colors {filter === option
              ? 'bg-[var(--brand-blue)] text-white'
              : 'ui:bg-muted ui:text-muted-foreground ui:hover:text-foreground'}"
            aria-pressed={filter === option}
            onclick={() => (filter = option)}
          >
            {$t(`office.shop.filters.${option}`)}
          </button>
        {/each}
      </div>
    </Sheet.Header>

    <div class="flex-1 overflow-y-auto px-5 py-4">
      {#if !officeApi.shop && officeApi.shopState === 'failed'}
        <div class="flex flex-col items-center gap-3 py-10 text-center" role="alert">
          <p class="ui:text-muted-foreground text-sm">{$t('office.shop.errors.load_failed')}</p>
          <Button size="sm" variant="outline" onclick={() => officeApi.loadShop()}>{$t('office.common.retry')}</Button>
        </div>
      {:else if !officeApi.shop}
        <div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {#each [0, 1, 2, 3, 4, 5] as index (index)}
            <Skeleton class="h-52 rounded-2xl" />
          {/each}
        </div>
      {:else if !visibleItems.length}
        <Empty title={$t('office.shop.empty_title')} description={$t('office.shop.empty_description')} />
      {:else}
        <ul class="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {#each visibleItems as item (item.key)}
            {@const rarity = OFFICE_RARITY_STYLES[item.rarity] ?? OFFICE_RARITY_STYLES.COMMON}
            <li
              class="ui:border-border ui:bg-card flex flex-col rounded-2xl border p-2.5"
              data-testid="office-shop-item-{item.key}"
              data-state={item.state}
            >
              <ItemThumb assetKey={item.assetKey} zone={item.zone} rarity={item.rarity} variant={item.variants[0]} />
              <span class="mt-2 w-fit rounded-full px-2 py-0.5 text-[0.68rem] font-medium {rarity.chipClass}">
                {$t(rarity.labelKey)}
              </span>
              <p class="ui:text-foreground mt-1 line-clamp-2 min-h-10 text-sm leading-5 font-semibold">
                {$t(itemNameKey(item.key))}
              </p>

              <div class="mt-auto pt-2">
                {#if item.state === 'OWNED'}
                  <p class="flex h-9 items-center gap-1.5 text-sm font-medium text-emerald-700 dark:text-emerald-400">
                    <CheckIcon class="size-4" aria-hidden="true" />
                    {$t('office.shop.owned')}
                  </p>
                {:else if item.state === 'REWARD_ONLY'}
                  <p class="ui:text-muted-foreground flex min-h-9 items-center gap-1.5 text-xs leading-4">
                    <TrophyIcon class="size-4 flex-none" aria-hidden="true" />
                    {$t('office.shop.reward_only', { level: item.grantedAtLevel ?? 1 })}
                  </p>
                {:else if item.state === 'SKILL_REWARD'}
                  <p class="ui:text-muted-foreground flex min-h-9 items-center gap-1.5 text-xs leading-4">
                    <AwardIcon class="size-4 flex-none" aria-hidden="true" />
                    {$t('office.shop.skill_reward')}
                  </p>
                {:else if item.state === 'LOCKED'}
                  <p class="ui:text-muted-foreground flex min-h-9 items-center gap-1.5 text-xs leading-4">
                    <LockIcon class="size-4 flex-none" aria-hidden="true" />
                    {$t('office.shop.locked', { level: item.levelRequired })}
                  </p>
                {:else}
                  <Button
                    size="sm"
                    class="w-full"
                    variant={item.coinShort > 0 ? 'outline' : 'default'}
                    disabled={item.coinShort > 0}
                    testId="office-shop-buy-{item.key}"
                    onclick={() => askToBuy(item)}
                  >
                    <CoinsIcon class="size-4" aria-hidden="true" />
                    {item.priceCoin}
                  </Button>
                  {#if item.coinShort > 0}
                    <p class="ui:text-muted-foreground mt-1 text-center text-[0.7rem]">
                      {$t('office.shop.coin_short', { amount: item.coinShort })}
                    </p>
                  {/if}
                {/if}
              </div>
            </li>
          {/each}
        </ul>
      {/if}
    </div>
  </Sheet.Content>
</Sheet.Root>

<Dialog.Root open={pending !== null} onOpenChange={handleConfirmOpenChange}>
  <Dialog.Content class="sm:max-w-sm">
    {#if pending}
      <Dialog.Header>
        <Dialog.Title>{$t('office.shop.confirm_title')}</Dialog.Title>
        <Dialog.Description>
          {$t('office.shop.confirm_description', {
            name: $t(itemNameKey(pending.item.key)),
            price: pending.item.priceCoin ?? 0,
            remaining: coinBalance - (pending.item.priceCoin ?? 0)
          })}
        </Dialog.Description>
      </Dialog.Header>
      <ItemThumb
        class="mx-auto w-40"
        assetKey={pending.item.assetKey}
        zone={pending.item.zone}
        rarity={pending.item.rarity}
        variant={pending.item.variants[0]}
      />
      <Dialog.Footer>
        <Button size="sm" variant="outline" onclick={() => (pending = null)}>{$t('office.common.cancel')}</Button>
        <Button
          size="sm"
          testId="office-shop-confirm"
          loading={officeApi.buyingItemKey !== null}
          disabled={officeApi.buyingItemKey !== null}
          onclick={confirmPurchase}
        >
          {$t('office.shop.confirm_action', { price: pending.item.priceCoin ?? 0 })}
        </Button>
      </Dialog.Footer>
    {/if}
  </Dialog.Content>
</Dialog.Root>
