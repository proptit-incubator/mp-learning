<script lang="ts">
  import * as Sidebar from '@cio/ui/base/sidebar';
  import LmsHeader from '$features/ui/navigation/lms-header.svelte';
  import { LMSSidebar } from '$features/ui/sidebar/lms-sidebar';
  import { ScrollToTop } from '@cio/ui/custom/scroll-to-top';
  import OfficeReturn from '$features/office/components/office-return.svelte';
  import OfficeMonitorFrame from '$features/office/components/office-monitor-frame.svelte';
  import { t } from '$lib/utils/functions/translations';

  interface Props {
    children?: import('svelte').Snippet;
  }

  let { children }: Props = $props();
</script>

<OfficeMonitorFrame>
  {#snippet onMonitor()}
    <div class="mx-auto flex w-full max-w-[1360px] min-w-0 flex-1 flex-col gap-4 px-4 py-4 md:px-8">
      {@render children?.()}
    </div>
  {/snippet}

  <Sidebar.Provider>
    <LMSSidebar />

    <Sidebar.Inset>
      <LmsHeader />

      <div class="mx-auto flex w-full max-w-[1360px] min-w-0 flex-1 flex-col gap-4 px-4 md:px-8 lg:px-10">
        {@render children?.()}
      </div>
      <ScrollToTop label={$t('common.scroll_to_top')} />
      <OfficeReturn />
    </Sidebar.Inset>
  </Sidebar.Provider>
</OfficeMonitorFrame>
