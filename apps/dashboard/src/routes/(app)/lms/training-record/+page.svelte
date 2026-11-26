<script lang="ts">
  import TrainingRecord from '$features/lms/components/training-record.svelte';
  import { currentOrg } from '$lib/utils/store/org';
  import { profile } from '$lib/utils/store/user';
  import { t } from '$lib/utils/functions/translations';
  import * as Page from '@cio/ui/base/page';
  import { Button } from '@cio/ui/base/button';
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
</script>

<svelte:head>
  <title>{$t('training_record.title')} · MP Learning</title>
</svelte:head>

<Page.Root class="w-full">
  <Page.Header>
    <Page.HeaderContent>
      <Page.Eyebrow>{$t('lms_navigation.group_learning')}</Page.Eyebrow>
      <Page.Title>{$t('training_record.title')}</Page.Title>
      <Page.Subtitle>{$t('training_record.subtitle')}</Page.Subtitle>
    </Page.HeaderContent>
  </Page.Header>
  <Page.Body>
    {#snippet child()}
      <div class="mx-auto flex w-full max-w-3xl">
        <Button href="/lms/mylearning" variant="outline" class="min-h-10">
          <ArrowLeft aria-hidden="true" />{$t('lms_navigation.my_learning')}
        </Button>
      </div>
      {#if $currentOrg.id && $profile.id}
        {#key `${$currentOrg.id}:${$profile.id}`}
          <TrainingRecord />
        {/key}
      {:else}
        <p role="status" class="ui:text-muted-foreground mx-auto w-full max-w-3xl text-sm">
          {$t('training_record.loading')}
        </p>
      {/if}
    {/snippet}
  </Page.Body>
</Page.Root>
