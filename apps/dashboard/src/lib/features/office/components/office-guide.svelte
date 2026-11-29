<script lang="ts">
  import XIcon from '@lucide/svelte/icons/x';

  import { t } from '$lib/utils/functions/translations';

  interface Props {
    onClose: () => void;
  }

  let { onClose }: Props = $props();

  const DESKTOP_STEPS = [
    { keys: ['W', 'A', 'S', 'D'], labelKey: 'office.guide.walk' },
    { keys: ['office.guide.key_drag'], labelKey: 'office.guide.look' },
    { keys: ['office.guide.key_click'], labelKey: 'office.guide.click_floor' },
    { keys: ['E'], labelKey: 'office.guide.use' },
    { keys: ['Shift'], labelKey: 'office.guide.brisk' }
  ];
  const TOUCH_STEPS = [
    { keys: ['office.guide.key_arrows'], labelKey: 'office.guide.touch_walk' },
    { keys: ['office.guide.key_swipe'], labelKey: 'office.guide.touch_look' },
    { keys: ['office.guide.key_tap'], labelKey: 'office.guide.touch_use' }
  ];
  const SHORTCUTS = [
    { key: 'H', labelKey: 'office.actions.my_desk' },
    { key: 'M', labelKey: 'office.actions.quick_travel' },
    { key: 'B', labelKey: 'office.actions.shop' },
    { key: 'T', labelKey: 'office.actions.decorate' },
    { key: 'P', labelKey: 'office.actions.people' },
    { key: 'V', labelKey: 'office.actions.viewpoint' }
  ];

  function keyLabel(key: string): string {
    return key.startsWith('office.') ? $t(key) : key;
  }
</script>

<svelte:window
  onkeydown={(event) => {
    if (event.key === 'Escape') onClose();
  }}
/>

<section class="office-guide" aria-labelledby="office-guide-title" data-testid="office-guide">
  <header class="flex items-start justify-between gap-3">
    <div>
      <h2 id="office-guide-title" class="text-base font-semibold">{$t('office.guide.title')}</h2>
      <p class="mt-0.5 text-xs text-white/70">{$t('office.guide.subtitle')}</p>
    </div>
    <button type="button" class="office-guide-close" aria-label={$t('office.guide.close')} onclick={onClose}>
      <XIcon class="custom size-4" aria-hidden="true" />
    </button>
  </header>

  {#each [{ steps: DESKTOP_STEPS, listClass: 'office-guide-desktop' }, { steps: TOUCH_STEPS, listClass: 'office-guide-touch' }] as group (group.listClass)}
    <ul class="mt-3 grid gap-2 {group.listClass}">
      {#each group.steps as step (step.labelKey)}
        <li class="flex items-center gap-2.5 rounded-xl bg-white/8 px-2.5 py-2">
          <span class="flex flex-none gap-1">
            {#each step.keys as key (key)}
              <kbd class="office-guide-key">{keyLabel(key)}</kbd>
            {/each}
          </span>
          <span class="text-[0.8rem] leading-snug text-white/90">{$t(step.labelKey)}</span>
        </li>
      {/each}
    </ul>
  {/each}

  <p class="office-guide-desktop mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-white/75">
    {#each SHORTCUTS as shortcut (shortcut.key)}
      <span class="flex items-center gap-1.5">
        <kbd class="office-guide-key">{shortcut.key}</kbd>
        {$t(shortcut.labelKey)}
      </span>
    {/each}
  </p>

  <button type="button" class="office-guide-start" data-testid="office-guide-start" onclick={onClose}>
    {$t('office.guide.start')}
  </button>
</section>

<style>
  .office-guide {
    width: min(92vw, 30rem);
    border-radius: 1.4rem;
    border: 1px solid rgb(255 255 255 / 0.14);
    background: rgb(15 22 48 / 0.86);
    padding: 1.1rem;
    color: #fff;
    box-shadow: 0 24px 60px rgb(10 16 40 / 0.4);
    backdrop-filter: blur(14px);
    animation: office-guide-in 260ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .office-guide-desktop {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .office-guide-touch {
    display: none;
  }

  .office-guide-key {
    display: inline-flex;
    height: 1.5rem;
    min-width: 1.5rem;
    align-items: center;
    justify-content: center;
    border-radius: 0.4rem;
    border-bottom: 2px solid rgb(0 0 0 / 0.25);
    background: #fff;
    padding: 0 0.4rem;
    font-family: inherit;
    font-size: 0.7rem;
    font-weight: 700;
    white-space: nowrap;
    color: #161e38;
  }

  .office-guide-close {
    display: flex;
    height: 1.9rem;
    width: 1.9rem;
    flex: none;
    align-items: center;
    justify-content: center;
    border-radius: 999px;
    background: rgb(255 255 255 / 0.1);
  }

  .office-guide-close:hover {
    background: rgb(255 255 255 / 0.2);
  }

  .office-guide-start {
    margin-top: 0.9rem;
    width: 100%;
    border-radius: 0.9rem;
    background: linear-gradient(120deg, #1859f1, #22a8e6);
    padding: 0.6rem;
    font-size: 0.875rem;
    font-weight: 600;
  }

  .office-guide-start:hover {
    filter: brightness(1.08);
  }

  @keyframes office-guide-in {
    from {
      opacity: 0;
      transform: translateY(12px) scale(0.98);
    }
  }

  @media (pointer: coarse) {
    .office-guide-desktop {
      display: none;
    }

    .office-guide-touch {
      display: grid;
    }
  }

  @media (max-width: 30rem) {
    .office-guide-desktop {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .office-guide {
      animation: none;
    }
  }
</style>
