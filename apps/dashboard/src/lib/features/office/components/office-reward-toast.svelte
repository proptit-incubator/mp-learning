<script lang="ts">
  import { untrack } from 'svelte';
  import CoinsIcon from '@lucide/svelte/icons/coins';
  import SparklesIcon from '@lucide/svelte/icons/sparkles';

  import { t } from '$lib/utils/functions/translations';

  import type { OfficeProfile } from '../utils/types';

  interface Props {
    profile: OfficeProfile;
    /** Missions done today, or null until today's plan is known. */
    missionsDone: number | null;
    businessDay: string | null;
    /** Where this browser remembers what the person last saw, one key per person and organization. */
    storageKey: string;
  }

  let { profile, missionsDone, businessDay, storageKey }: Props = $props();

  interface Seen {
    totalXp: number;
    coinBalance: number;
    day: string | null;
    missionsDone: number;
  }

  interface Gain {
    xp: number;
    coin: number;
    missions: number;
  }

  const SHOW_MS = 6000;

  let gain = $state<Gain | null>(null);
  let hideTimer: ReturnType<typeof setTimeout> | null = null;

  function readSeen(): Seen | null {
    try {
      const stored = localStorage.getItem(storageKey);

      return stored ? (JSON.parse(stored) as Seen) : null;
    } catch {
      return null;
    }
  }

  function writeSeen(seen: Seen) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(seen));
    } catch {
      return;
    }
  }

  function show(next: Gain) {
    gain = next;
    if (hideTimer) clearTimeout(hideTimer);
    hideTimer = setTimeout(() => (gain = null), SHOW_MS);
  }

  $effect(() => {
    const now: Seen = {
      totalXp: profile.totalXp,
      coinBalance: profile.coinBalance,
      day: businessDay,
      missionsDone: missionsDone ?? 0
    };
    const isPlanKnown = missionsDone !== null;

    untrack(() => {
      const seen = readSeen();
      const isSameDay = seen?.day !== null && seen?.day === now.day;
      const missions = seen && isPlanKnown && isSameDay ? Math.max(0, now.missionsDone - seen.missionsDone) : 0;
      const xp = seen ? Math.max(0, now.totalXp - seen.totalXp) : 0;
      const coin = seen && xp > 0 ? Math.max(0, now.coinBalance - seen.coinBalance) : 0;
      if (xp > 0 || missions > 0) show({ xp, coin, missions });

      writeSeen({
        ...now,
        day: isPlanKnown ? now.day : (seen?.day ?? null),
        missionsDone: isPlanKnown ? now.missionsDone : (seen?.missionsDone ?? 0)
      });
    });
  });

  $effect(() => () => {
    if (hideTimer) clearTimeout(hideTimer);
  });
</script>

{#if gain}
  <div class="office-reward" role="status" aria-live="polite" data-testid="office-reward-toast">
    <SparklesIcon class="custom size-5 flex-none text-amber-300" aria-hidden="true" />
    <div class="min-w-0">
      <p class="font-semibold">
        {#if gain.xp > 0}
          +{gain.xp} EXP
          {#if gain.coin > 0}
            <span class="office-reward-coin">
              · <CoinsIcon class="custom inline size-3.5 align-[-2px]" aria-hidden="true" /> +{gain.coin} Coin
            </span>
          {/if}
        {:else}
          {$t('office.reward.missions', { count: gain.missions })}
        {/if}
      </p>
      <p class="text-xs opacity-80">
        {gain.xp > 0 && gain.missions > 0
          ? $t('office.reward.missions', { count: gain.missions })
          : $t('office.reward.from_learning')}
      </p>
    </div>
    <button
      type="button"
      class="office-reward-close"
      aria-label={$t('office.common.close')}
      onclick={() => (gain = null)}
    >
      ×
    </button>
  </div>
{/if}

<style>
  .office-reward {
    position: fixed;
    top: 7.5rem;
    left: 50%;
    z-index: 45;
    display: flex;
    max-width: calc(100vw - 2rem);
    transform: translateX(-50%);
    align-items: center;
    gap: 0.75rem;
    border-radius: 1rem;
    border: 1px solid rgb(255 255 255 / 0.16);
    background: linear-gradient(135deg, rgb(24 89 241 / 0.95), rgb(15 22 48 / 0.95));
    padding: 0.7rem 0.9rem 0.7rem 1rem;
    color: #fff;
    box-shadow: 0 16px 40px rgb(10 16 40 / 0.35);
    animation: office-reward-in 420ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .office-reward-coin {
    color: #fcd34d;
  }

  .office-reward-close {
    margin-left: 0.25rem;
    border-radius: 999px;
    padding: 0 0.4rem;
    font-size: 1.1rem;
    line-height: 1.4;
    color: rgb(255 255 255 / 0.7);
  }

  .office-reward-close:hover {
    color: #fff;
  }

  @keyframes office-reward-in {
    from {
      opacity: 0;
      transform: translate(-50%, -0.75rem) scale(0.96);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .office-reward {
      animation: none;
    }
  }
</style>
