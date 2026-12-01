<script lang="ts">
  import { tick } from 'svelte';
  import XIcon from '@lucide/svelte/icons/x';

  import { t } from '$lib/utils/functions/translations';

  import type { OfficeScreenRect } from '../scene/office-scene';
  import { tourElement, type OfficeTourStep } from '../utils/office-tour';

  interface Props {
    steps: OfficeTourStep[];
    index: number;
    /** Where the step's 3D object is on screen, reported by the stage once the camera stands in front of it. */
    objectRect: OfficeScreenRect | null;
    onIndexChange: (index: number) => void;
    onClose: () => void;
  }

  let { steps, index, objectRect, onIndexChange, onClose }: Props = $props();

  const SPOTLIGHT_PADDING = 8;
  const CARD_GAP = 14;
  const EDGE = 12;
  const MOBILE_WIDTH = 640;
  const DESKTOP_CONTROLS = [
    { keys: ['W', 'A', 'S', 'D'], labelKey: 'office.guide.walk' },
    { keys: ['office.guide.key_drag'], labelKey: 'office.guide.look' },
    { keys: ['office.guide.key_click'], labelKey: 'office.guide.click_floor' },
    { keys: ['E'], labelKey: 'office.guide.use' },
    { keys: ['Shift'], labelKey: 'office.guide.brisk' }
  ];
  const TOUCH_CONTROLS = [
    { keys: ['office.guide.key_arrows'], labelKey: 'office.guide.touch_walk' },
    { keys: ['office.guide.key_swipe'], labelKey: 'office.guide.touch_look' },
    { keys: ['office.guide.key_tap'], labelKey: 'office.guide.touch_use' }
  ];

  let card = $state<HTMLElement | null>(null);
  let primaryButton = $state<HTMLButtonElement | null>(null);
  let cardHeight = $state(0);
  let viewport = $state({ width: 0, height: 0 });
  let elementRect = $state<OfficeScreenRect | null>(null);

  const step = $derived(steps[index]);
  const isFirst = $derived(index === 0);
  const isLast = $derived(index === steps.length - 1);
  const target = $derived(step?.target.kind === 'object' ? objectRect : elementRect);
  const isMobile = $derived(viewport.width < MOBILE_WIDTH);
  const spotlight = $derived(target ? clampedSpotlight(target) : null);
  const cardStyle = $derived(placeCard());

  /** The target grown by the padding, kept inside the viewport so an object filling the view still reads as framed. */
  function clampedSpotlight(rect: OfficeScreenRect): OfficeScreenRect {
    const left = Math.max(rect.x - SPOTLIGHT_PADDING, SPOTLIGHT_PADDING);
    const top = Math.max(rect.y - SPOTLIGHT_PADDING, SPOTLIGHT_PADDING);
    const right = Math.min(rect.x + rect.width + SPOTLIGHT_PADDING, viewport.width - SPOTLIGHT_PADDING);
    const bottom = Math.min(rect.y + rect.height + SPOTLIGHT_PADDING, viewport.height - SPOTLIGHT_PADDING);

    return { x: left, y: top, width: Math.max(right - left, 0), height: Math.max(bottom - top, 0) };
  }

  function measure() {
    viewport = { width: window.innerWidth, height: window.innerHeight };
    if (step?.target.kind !== 'element') {
      elementRect = null;

      return;
    }

    const bounds = tourElement(step.target.selector)?.getBoundingClientRect();
    elementRect = bounds ? { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height } : null;
  }

  /** Where the card goes: beside the spotlight on wide screens, docked to the free edge on narrow ones. */
  function placeCard(): string {
    if (isMobile) {
      const isTargetLow = spotlight !== null && spotlight.y + spotlight.height / 2 > viewport.height / 2;

      return isTargetLow
        ? `top: ${EDGE}px; left: ${EDGE}px; right: ${EDGE}px;`
        : `bottom: ${EDGE}px; left: ${EDGE}px; right: ${EDGE}px;`;
    }

    const width = card?.offsetWidth ?? 352;
    if (!spotlight) return `top: ${(viewport.height - cardHeight) / 2}px; left: ${(viewport.width - width) / 2}px;`;

    const left = Math.min(Math.max(spotlight.x + spotlight.width / 2 - width / 2, EDGE), viewport.width - width - EDGE);
    const below = spotlight.y + spotlight.height + CARD_GAP;
    if (below + cardHeight <= viewport.height - EDGE) return `top: ${below}px; left: ${left}px;`;

    const above = spotlight.y - CARD_GAP - cardHeight;
    if (above >= EDGE) return `top: ${above}px; left: ${left}px;`;

    const top = Math.min(Math.max(spotlight.y, EDGE), viewport.height - cardHeight - EDGE);
    const right = spotlight.x + spotlight.width + CARD_GAP;
    if (right + width <= viewport.width - EDGE) return `top: ${top}px; left: ${right}px;`;

    return `top: ${top}px; left: ${Math.max(spotlight.x - CARD_GAP - width, EDGE)}px;`;
  }

  function keyLabel(key: string): string {
    return key.startsWith('office.') ? $t(key) : key;
  }

  function go(next: number) {
    if (next < 0) return;
    if (next >= steps.length) {
      onClose();

      return;
    }

    onIndexChange(next);
  }

  $effect(() => {
    measure();
    void tick().then(() => primaryButton?.focus({ preventScroll: true }));
  });

  function handleKey(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      go(index + 1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      go(index - 1);
    } else if (event.key === 'Tab' && card) {
      const focusable = [...card.querySelectorAll<HTMLElement>('button:not([disabled])')];
      const first = focusable[0];
      const last = focusable.at(-1);
      const isLeavingBack = event.shiftKey && document.activeElement === first;
      const isLeavingForward = !event.shiftKey && document.activeElement === last;
      if (!isLeavingBack && !isLeavingForward) return;

      event.preventDefault();
      (isLeavingBack ? last : first)?.focus();
    }
  }
</script>

<svelte:window onkeydown={handleKey} onresize={measure} />

{#if step}
  <div class="office-tour" data-testid="office-tour" data-step={step.id}>
    <div class="office-tour-blocker" class:is-dimmed={!spotlight} aria-hidden="true"></div>
    {#if spotlight}
      <div
        class="office-tour-spotlight"
        style="transform: translate({spotlight.x}px, {spotlight.y}px); width: {spotlight.width}px; height: {spotlight.height}px;"
        aria-hidden="true"
      ></div>
    {/if}

    <div
      bind:this={card}
      bind:clientHeight={cardHeight}
      class="office-tour-card"
      class:is-docked={isMobile}
      style={cardStyle}
      role="dialog"
      aria-modal="true"
      aria-labelledby="office-tour-title"
      aria-describedby="office-tour-body"
      data-testid="office-tour-card"
    >
      <header class="flex items-start justify-between gap-3">
        <div class="min-w-0">
          <p
            class="text-[0.7rem] font-semibold tracking-wide text-[#7fd8f2] tabular-nums"
            data-testid="office-tour-counter"
          >
            {$t('office.tour.counter', { current: index + 1, total: steps.length })}
          </p>
          <h2 id="office-tour-title" class="mt-0.5 text-base font-semibold">
            {$t(`office.tour.steps.${step.id}.title`)}
          </h2>
        </div>
        <button type="button" class="office-tour-close" aria-label={$t('office.tour.skip')} onclick={onClose}>
          <XIcon class="custom size-4" aria-hidden="true" />
        </button>
      </header>

      <p id="office-tour-body" class="mt-1.5 text-[0.85rem] leading-relaxed text-white/85">
        {$t(`office.tour.steps.${step.id}.body`)}
      </p>

      {#if step.id === 'welcome'}
        {#each [{ controls: DESKTOP_CONTROLS, listClass: 'is-desktop' }, { controls: TOUCH_CONTROLS, listClass: 'is-touch' }] as group (group.listClass)}
          <ul class="office-tour-controls mt-3 grid gap-1.5 {group.listClass}">
            {#each group.controls as control (control.labelKey)}
              <li class="flex items-center gap-2 rounded-lg bg-white/8 px-2 py-1.5">
                <span class="flex flex-none gap-1">
                  {#each control.keys as key (key)}
                    <kbd class="office-tour-key">{keyLabel(key)}</kbd>
                  {/each}
                </span>
                <span class="text-[0.75rem] leading-snug text-white/85">{$t(control.labelKey)}</span>
              </li>
            {/each}
          </ul>
        {/each}
      {/if}

      {#if step.shortcut}
        <p class="office-tour-shortcut mt-2.5 flex items-center gap-1.5 text-xs text-white/70">
          {$t('office.tour.shortcut')}
          <kbd class="office-tour-key">{step.shortcut}</kbd>
        </p>
      {/if}

      <footer class="mt-4 flex items-center justify-between gap-2">
        {#if isLast}
          <span></span>
        {:else}
          <button type="button" class="office-tour-link" data-testid="office-tour-skip" onclick={onClose}>
            {$t('office.tour.skip')}
          </button>
        {/if}
        <div class="flex items-center gap-2">
          <button
            type="button"
            class="office-tour-secondary"
            disabled={isFirst}
            data-testid="office-tour-back"
            onclick={() => go(index - 1)}
          >
            {$t('office.tour.back')}
          </button>
          <button
            bind:this={primaryButton}
            type="button"
            class="office-tour-primary"
            data-testid={isLast ? 'office-tour-finish' : 'office-tour-next'}
            onclick={() => go(index + 1)}
          >
            {$t(isLast ? 'office.tour.finish' : 'office.tour.next')}
          </button>
        </div>
      </footer>
    </div>
  </div>
{/if}

<style>
  .office-tour {
    position: fixed;
    inset: 0;
    z-index: 40;
  }

  .office-tour-blocker {
    position: absolute;
    inset: 0;
    transition: background-color 200ms ease;
  }

  .office-tour-blocker.is-dimmed {
    background: rgb(10 16 40 / 0.62);
  }

  .office-tour-spotlight {
    position: absolute;
    top: 0;
    left: 0;
    border-radius: 0.9rem;
    box-shadow:
      0 0 0 2px rgb(127 216 242 / 0.9),
      0 0 0 9999px rgb(10 16 40 / 0.62);
    pointer-events: none;
    transition:
      transform 260ms cubic-bezier(0.22, 1, 0.36, 1),
      width 260ms cubic-bezier(0.22, 1, 0.36, 1),
      height 260ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .office-tour-card {
    position: absolute;
    width: min(92vw, 24rem);
    border-radius: 1.2rem;
    border: 1px solid rgb(255 255 255 / 0.14);
    background: rgb(15 22 48 / 0.94);
    padding: 1rem;
    color: #fff;
    box-shadow: 0 24px 60px rgb(10 16 40 / 0.45);
    transition:
      top 260ms cubic-bezier(0.22, 1, 0.36, 1),
      left 260ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .office-tour-card.is-docked {
    width: auto;
  }

  .office-tour-controls.is-touch {
    display: none;
  }

  .office-tour-key {
    display: inline-flex;
    height: 1.4rem;
    min-width: 1.4rem;
    align-items: center;
    justify-content: center;
    border-radius: 0.35rem;
    border-bottom: 2px solid rgb(0 0 0 / 0.25);
    background: #fff;
    padding: 0 0.35rem;
    font-family: inherit;
    font-size: 0.68rem;
    font-weight: 700;
    white-space: nowrap;
    color: #161e38;
  }

  .office-tour-close {
    display: flex;
    height: 1.8rem;
    width: 1.8rem;
    flex: none;
    align-items: center;
    justify-content: center;
    border-radius: 999px;
    background: rgb(255 255 255 / 0.1);
  }

  .office-tour-close:hover {
    background: rgb(255 255 255 / 0.2);
  }

  .office-tour-link {
    font-size: 0.8rem;
    color: rgb(255 255 255 / 0.7);
  }

  .office-tour-link:hover {
    color: #fff;
  }

  .office-tour-secondary,
  .office-tour-primary {
    border-radius: 0.75rem;
    padding: 0.45rem 0.9rem;
    font-size: 0.85rem;
    font-weight: 600;
  }

  .office-tour-secondary {
    background: rgb(255 255 255 / 0.1);
  }

  .office-tour-secondary:disabled {
    opacity: 0.4;
  }

  .office-tour-primary {
    background: linear-gradient(120deg, #1859f1, #22a8e6);
  }

  .office-tour-primary:hover,
  .office-tour-secondary:not(:disabled):hover {
    filter: brightness(1.12);
  }

  .office-tour-close:focus-visible,
  .office-tour-link:focus-visible,
  .office-tour-secondary:focus-visible,
  .office-tour-primary:focus-visible {
    outline: 2px solid #7fd8f2;
    outline-offset: 2px;
  }

  @media (pointer: coarse) {
    .office-tour-controls.is-desktop {
      display: none;
    }

    .office-tour-controls.is-touch {
      display: grid;
    }

    .office-tour-shortcut {
      display: none;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .office-tour-blocker,
    .office-tour-spotlight,
    .office-tour-card {
      transition: none;
    }
  }
</style>
