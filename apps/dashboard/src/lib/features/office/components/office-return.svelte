<script lang="ts">
  import { onMount } from 'svelte';
  import DoorOpenIcon from '@lucide/svelte/icons/door-open';

  import { page } from '$app/state';
  import { t } from '$lib/utils/functions/translations';
  import { currentOrg } from '$lib/utils/store/org';

  import { OFFICE_2D_PATH, OFFICE_3D_PATH, isInOfficeMonitor, isOnOfficeTrip } from '../utils/view-mode';

  interface Props {
    /** Sits higher, above a bar fixed to the bottom of the page. */
    isRaised?: boolean;
  }

  let { isRaised = false }: Props = $props();

  let isOnTrip = $state(false);

  const isShown = $derived(
    isOnTrip && $currentOrg.settings?.office?.enabled === true && !page.url.pathname.startsWith(OFFICE_2D_PATH)
  );

  onMount(() => {
    isOnTrip = isOnOfficeTrip() && !isInOfficeMonitor();
  });
</script>

{#if isShown}
  <a href={OFFICE_3D_PATH} class="office-return" class:is-raised={isRaised} data-testid="office-return">
    <DoorOpenIcon class="custom size-4" aria-hidden="true" />
    {$t('office.view.back_to_office')}
  </a>
{/if}

<style>
  .office-return {
    position: fixed;
    bottom: 1.25rem;
    left: 50%;
    z-index: 40;
    display: flex;
    transform: translateX(-50%);
    align-items: center;
    gap: 0.5rem;
    border-radius: 999px;
    border: 1px solid rgb(255 255 255 / 0.14);
    background: rgb(15 22 48 / 0.9);
    padding: 0.6rem 1.1rem;
    font-size: 0.85rem;
    font-weight: 600;
    white-space: nowrap;
    color: #fff;
    box-shadow: 0 12px 32px rgb(10 16 40 / 0.3);
    backdrop-filter: blur(10px);
    transition:
      transform 160ms ease,
      background-color 160ms ease;
  }

  .office-return.is-raised {
    bottom: 6.5rem;
  }

  .office-return:hover {
    transform: translateX(-50%) translateY(-2px);
    background: #1859f1;
  }

  .office-return:focus-visible {
    outline: 2px solid #7fd8f2;
    outline-offset: 2px;
  }

  @media (prefers-reduced-motion: reduce) {
    .office-return {
      transition: none;
    }
  }
</style>
