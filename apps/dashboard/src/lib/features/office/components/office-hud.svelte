<script lang="ts">
  import CoinsIcon from '@lucide/svelte/icons/coins';
  import FlameIcon from '@lucide/svelte/icons/flame';
  import { t } from '$lib/utils/functions/translations';

  import type { OfficeProfile } from '../utils/types';

  interface Props {
    profile: OfficeProfile;
    fullname: string;
    /** `glass` is the dark translucent look that stays readable on top of the 3D office. */
    tone?: 'card' | 'glass';
    /** The learning streak in days; the chip is hidden until it is known. */
    streakDays?: number | null;
    onStreak?: () => void;
  }

  let { profile, fullname, tone = 'card', streakDays = null, onStreak }: Props = $props();

  const progressPercent = $derived(
    profile.xpForNextLevel ? Math.min(100, Math.round((profile.xpIntoLevel / profile.xpForNextLevel) * 100)) : 100
  );
  const rankLabel = $derived($t(`office.ranks.${profile.rankKey.toLowerCase()}`));
  const xpLabel = $derived(
    profile.xpForNextLevel
      ? $t('office.hud.xp_progress', { current: profile.xpIntoLevel, total: profile.xpForNextLevel })
      : $t('office.hud.xp_max', { total: profile.totalXp })
  );
</script>

<div class="office-hud flex items-stretch gap-2" class:is-glass={tone === 'glass'} data-testid="office-hud">
  <section
    class="office-hud-card flex min-w-0 items-center gap-3 py-2 pr-4 pl-2"
    aria-label={$t('office.hud.level_label', { level: profile.level })}
    data-tour="profile"
  >
    <div
      class="office-hud-level flex size-11 flex-none flex-col items-center justify-center rounded-full text-white"
      data-testid="office-hud-level"
      data-level={profile.level}
    >
      <span class="text-[0.55rem] leading-none font-semibold tracking-wide uppercase opacity-85">
        {$t('office.hud.level_short')}
      </span>
      <span class="text-lg leading-tight font-bold">{profile.level}</span>
    </div>

    <div class="min-w-0 {tone === 'glass' ? 'w-24 sm:w-44' : 'w-52'}">
      <div class="flex items-baseline justify-between gap-2">
        <p class="office-hud-strong truncate text-sm font-semibold">{fullname}</p>
        <span class="office-hud-accent flex-none text-xs font-medium">{rankLabel}</span>
      </div>
      <div
        class="office-hud-track mt-1.5 h-1.5 overflow-hidden rounded-full"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progressPercent}
        aria-label={xpLabel}
      >
        <div class="office-xp-fill h-full rounded-full" style="width: {progressPercent}%"></div>
      </div>
      <p class="office-hud-muted mt-1 text-[0.7rem]" data-testid="office-hud-xp" data-total-xp={profile.totalXp}>
        {xpLabel}
      </p>
    </div>
  </section>

  <section
    class="office-hud-card flex flex-none items-center gap-2 pr-4 pl-2"
    aria-label={$t('office.hud.coin_label', { amount: profile.coinBalance })}
    data-tour="coin"
  >
    <span class="flex size-9 items-center justify-center rounded-full bg-amber-400/90 text-amber-950">
      <CoinsIcon class="size-4.5" strokeWidth={2.2} aria-hidden="true" />
    </span>
    <div class="leading-tight">
      <p
        class="office-hud-strong text-base font-bold tabular-nums"
        data-testid="office-hud-coin"
        data-coin={profile.coinBalance}
      >
        {profile.coinBalance.toLocaleString('vi-VN')}
      </p>
      <p class="office-hud-muted text-[0.7rem] {tone === 'glass' ? 'max-sm:hidden' : ''}">{$t('office.hud.coin')}</p>
    </div>
  </section>

  {#if streakDays !== null}
    <button
      type="button"
      class="office-hud-card flex flex-none items-center gap-1.5 px-3.5"
      aria-label={$t('office.today.streak.current', { days: streakDays })}
      data-testid="office-hud-streak"
      data-tour="streak"
      onclick={() => onStreak?.()}
    >
      <FlameIcon class="custom size-4.5 text-orange-400" aria-hidden="true" />
      <span class="office-hud-strong text-base font-bold tabular-nums">{streakDays}</span>
    </button>
  {/if}
</div>

<style>
  .office-hud {
    --hud-strong: var(--foreground, #161e38);
    --hud-muted: var(--muted-foreground, #64748b);
    --hud-accent: var(--brand-blue, #1859f1);
    --hud-track: var(--muted, #e8ecf3);
    --hud-surface: color-mix(in srgb, var(--card, #fff) 92%, transparent);
    --hud-border: rgb(255 255 255 / 0.7);
  }

  .office-hud.is-glass {
    --hud-strong: #fff;
    --hud-muted: rgb(255 255 255 / 0.68);
    --hud-accent: #7fd8f2;
    --hud-track: rgb(255 255 255 / 0.18);
    --hud-surface: rgb(15 22 48 / 0.72);
    --hud-border: rgb(255 255 255 / 0.12);
  }

  :global(.dark) .office-hud:not(.is-glass) {
    --hud-border: rgb(255 255 255 / 0.08);
  }

  .office-hud-card {
    border-radius: 999px;
    border: 1px solid var(--hud-border);
    background: var(--hud-surface);
    box-shadow:
      0 1px 2px rgb(10 16 40 / 0.08),
      0 10px 30px rgb(10 16 40 / 0.18);
    backdrop-filter: blur(10px);
  }

  .office-hud-level {
    background: linear-gradient(140deg, var(--brand-blue, #1859f1), var(--brand-cyan, #22c3e6));
    box-shadow: inset 0 0 0 2px rgb(255 255 255 / 0.28);
  }

  .office-hud-strong {
    color: var(--hud-strong);
  }

  .office-hud-muted {
    color: var(--hud-muted);
  }

  .office-hud-accent {
    color: var(--hud-accent);
  }

  .office-hud-track {
    background: var(--hud-track);
  }

  .office-xp-fill {
    background: linear-gradient(90deg, var(--brand-blue, #1859f1), var(--brand-cyan, #22c3e6));
    transition: width 400ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .is-glass .office-xp-fill {
    background: linear-gradient(90deg, #4f8bff, #5fe0f5);
  }

  @media (prefers-reduced-motion: reduce) {
    .office-xp-fill {
      transition: none;
    }
  }
</style>
