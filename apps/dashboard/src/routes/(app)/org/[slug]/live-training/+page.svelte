<script lang="ts">
  import * as Page from '@cio/ui/base/page';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import LiveTrainingSchedule from '$features/live-training/components/live-training-schedule.svelte';
  import { currentOrg } from '$lib/utils/store/org';
  import { profile } from '$lib/utils/store/user';
  import { t } from '$lib/utils/functions/translations';
</script>

<svelte:head>
  <title>{$t('live_training.title')} · MP Learning</title>
</svelte:head>

<Page.Root class="w-full">
  <Page.Header>
    <Page.HeaderContent>
      <Page.Title>{$t('live_training.title')}</Page.Title>
      <Page.Subtitle>{$t('live_training.subtitle')}</Page.Subtitle>
    </Page.HeaderContent>
  </Page.Header>
  <Page.Body>
    {#snippet child()}
      {#if $currentOrg.id && $profile.id}
        {#key `${$currentOrg.id}:${$profile.id}`}
          <LiveTrainingSchedule />
        {/key}
      {:else}
        <Skeleton class="h-28 w-full rounded-xl" />
      {/if}
    {/snippet}
  </Page.Body>
</Page.Root>
