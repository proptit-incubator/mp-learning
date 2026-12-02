<script lang="ts">
  import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
  import ExternalLinkIcon from '@lucide/svelte/icons/external-link';
  import MonitorIcon from '@lucide/svelte/icons/monitor';
  import { Spinner } from '@cio/ui/base/spinner';

  import { t } from '$lib/utils/functions/translations';

  import { OFFICE_MONITOR_CLOSE_MESSAGE } from '../utils/view-mode';

  interface Props {
    /** The learning page to show, or null when the monitor is off. */
    url: string | null;
    onClose: () => void;
  }

  let { url, onClose }: Props = $props();

  let frame = $state<HTMLIFrameElement | null>(null);
  let isLoading = $state(true);
  let title = $state('');

  $effect(() => {
    if (url) {
      isLoading = true;
      title = '';
    }
  });

  $effect(() => {
    if (!url) return;

    function handleMessage(event: MessageEvent) {
      if (event.origin === window.location.origin && event.data?.type === OFFICE_MONITOR_CLOSE_MESSAGE) onClose();
    }
    function handleKeydown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('message', handleMessage);
    window.addEventListener('keydown', handleKeydown);

    return () => {
      window.removeEventListener('message', handleMessage);
      window.removeEventListener('keydown', handleKeydown);
    };
  });

  function handleLoad() {
    isLoading = false;
    try {
      title = frame?.contentDocument?.title ?? '';
      frame?.contentWindow?.focus();
    } catch {
      title = '';
    }
  }

  /** Leaves the office for the page shown, as a normal full page. */
  function openFullPage() {
    let target = url ?? '/lms';
    try {
      const current = frame?.contentWindow?.location;
      if (current) target = `${current.pathname}${current.search}`;
    } catch {
      target = url ?? '/lms';
    }
    window.location.href = target;
  }
</script>

{#if url}
  <div
    class="office-monitor"
    role="dialog"
    aria-modal="true"
    aria-label={$t('office.monitor.label')}
    data-testid="office-monitor"
  >
    <div class="office-monitor-screen">
      <header class="office-monitor-bar">
        <button type="button" class="office-monitor-back" data-testid="office-monitor-close" onclick={onClose}>
          <ArrowLeftIcon class="custom size-4" aria-hidden="true" />
          {$t('office.monitor.back')}
        </button>
        <p class="office-monitor-title">
          <MonitorIcon class="custom size-4 flex-none opacity-70" aria-hidden="true" />
          <span class="truncate">{title || $t('office.monitor.label')}</span>
        </p>
        <button
          type="button"
          class="office-monitor-icon"
          aria-label={$t('office.monitor.full_page')}
          title={$t('office.monitor.full_page')}
          onclick={openFullPage}
        >
          <ExternalLinkIcon class="custom size-4" aria-hidden="true" />
        </button>
      </header>
      <div class="office-monitor-body">
        {#if isLoading}
          <div class="office-monitor-loading" aria-busy="true">
            <Spinner class="size-6" />
            <span>{$t('office.monitor.loading')}</span>
          </div>
        {/if}
        <iframe
          bind:this={frame}
          src={url}
          title={title || $t('office.monitor.label')}
          allow="microphone; camera; autoplay; fullscreen; clipboard-write; encrypted-media; picture-in-picture"
          allowfullscreen
          onload={handleLoad}
          data-testid="office-monitor-frame"
        ></iframe>
      </div>
    </div>
  </div>
{/if}

<style>
  .office-monitor {
    position: fixed;
    inset: 0;
    z-index: 100;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 1.25rem;
    background: rgb(8 12 28 / 0.55);
    backdrop-filter: blur(3px);
    animation: office-monitor-fade 200ms ease-out;
  }

  .office-monitor-screen {
    display: flex;
    height: 100%;
    width: min(1400px, 100%);
    flex-direction: column;
    overflow: hidden;
    border-radius: 1.1rem;
    border: 10px solid #111827;
    background: #0b1022;
    box-shadow:
      0 0 0 1px rgb(255 255 255 / 0.06),
      0 30px 80px rgb(0 0 0 / 0.5);
    animation: office-monitor-zoom 320ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .office-monitor-bar {
    display: flex;
    flex: none;
    align-items: center;
    gap: 0.75rem;
    background: #111827;
    padding: 0.4rem 0.5rem 0.55rem;
    color: #fff;
  }

  .office-monitor-back {
    display: flex;
    flex: none;
    align-items: center;
    gap: 0.4rem;
    border-radius: 999px;
    background: #1859f1;
    padding: 0.4rem 0.9rem;
    font-size: 0.85rem;
    font-weight: 600;
  }

  .office-monitor-back:hover {
    background: #2d6bff;
  }

  .office-monitor-title {
    display: flex;
    min-width: 0;
    flex: 1;
    align-items: center;
    gap: 0.5rem;
    font-size: 0.85rem;
    color: rgb(255 255 255 / 0.8);
  }

  .office-monitor-icon {
    display: flex;
    height: 2rem;
    width: 2rem;
    flex: none;
    align-items: center;
    justify-content: center;
    border-radius: 999px;
    color: rgb(255 255 255 / 0.75);
  }

  .office-monitor-icon:hover {
    background: rgb(255 255 255 / 0.12);
    color: #fff;
  }

  .office-monitor-body {
    position: relative;
    flex: 1;
    overflow: hidden;
    border-radius: 0.4rem;
    background: var(--background, #fff);
  }

  .office-monitor-body iframe {
    height: 100%;
    width: 100%;
    border: 0;
  }

  .office-monitor-loading {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.75rem;
    font-size: 0.85rem;
    color: var(--muted-foreground, #64748b);
  }

  @media (max-width: 640px) {
    .office-monitor {
      padding: 0;
    }

    .office-monitor-screen {
      border-width: 0;
      border-radius: 0;
    }
  }

  @keyframes office-monitor-fade {
    from {
      opacity: 0;
    }
  }

  @keyframes office-monitor-zoom {
    from {
      opacity: 0;
      transform: scale(0.92);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .office-monitor,
    .office-monitor-screen {
      animation: none;
    }
  }
</style>
