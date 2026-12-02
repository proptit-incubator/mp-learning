<script lang="ts">
  import { onMount, type Snippet } from 'svelte';

  import { page } from '$app/state';

  import { OFFICE_MONITOR_PARAM, OFFICE_MONITOR_PARAM_VALUE, isInOfficeMonitor } from '../utils/view-mode';

  interface Props {
    /** The page as it looks on the office monitor, without the LMS frame around it. */
    onMonitor: Snippet;
    /** The page as it normally looks. */
    children: Snippet;
  }

  let { onMonitor, children }: Props = $props();

  let isDetected = $state(false);

  const isOnMonitor = $derived(
    isDetected || page.url.searchParams.get(OFFICE_MONITOR_PARAM) === OFFICE_MONITOR_PARAM_VALUE
  );

  onMount(() => {
    isDetected = isInOfficeMonitor();
  });
</script>

{#if isOnMonitor}
  {@render onMonitor()}
{:else}
  {@render children()}
{/if}
