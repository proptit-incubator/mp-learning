<script lang="ts">
  import CoinsIcon from '@lucide/svelte/icons/coins';
  import { Button } from '@cio/ui/base/button';
  import * as Dialog from '@cio/ui/base/dialog';
  import { officeLevelUpCoinReward } from '@cio/utils/functions/office-level';

  import { t } from '$lib/utils/functions/translations';

  interface Props {
    level: number | null;
    rankKey: string;
    onClose: () => void;
  }

  let { level, rankKey, onClose }: Props = $props();

  function handleOpenChange(isOpen: boolean) {
    if (!isOpen) onClose();
  }
</script>

<Dialog.Root open={level !== null} onOpenChange={handleOpenChange}>
  <Dialog.Content class="overflow-hidden sm:max-w-sm" data-testid="office-level-up">
    {#if level !== null}
      <div
        class="office-level-burst mx-auto mt-2 flex size-24 flex-col items-center justify-center rounded-3xl text-white"
      >
        <span class="text-xs font-medium tracking-wide uppercase opacity-85">{$t('office.hud.level_short')}</span>
        <span class="text-4xl leading-none font-bold">{level}</span>
      </div>
      <Dialog.Header class="text-center sm:text-center">
        <Dialog.Title class="text-xl">{$t('office.level_up.title', { level })}</Dialog.Title>
        <Dialog.Description>
          {$t('office.level_up.description', { rank: $t(`office.ranks.${rankKey.toLowerCase()}`) })}
        </Dialog.Description>
      </Dialog.Header>
      <p
        class="mx-auto flex w-fit items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-sm font-semibold text-amber-800"
      >
        <CoinsIcon class="size-4" aria-hidden="true" />
        {$t('office.level_up.coin_reward', { amount: officeLevelUpCoinReward(level) })}
      </p>
      <Dialog.Footer class="sm:justify-center">
        <Button size="sm" testId="office-level-up-close" onclick={onClose}>{$t('office.level_up.action')}</Button>
      </Dialog.Footer>
    {/if}
  </Dialog.Content>
</Dialog.Root>

<style>
  .office-level-burst {
    background: linear-gradient(135deg, var(--brand-blue, #1859f1), var(--brand-cyan, #22c3e6));
    box-shadow: 0 12px 32px rgb(24 89 241 / 0.35);
    animation: office-level-pop 520ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  @keyframes office-level-pop {
    from {
      transform: scale(0.6) rotate(-8deg);
      opacity: 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .office-level-burst {
      animation: none;
    }
  }
</style>
