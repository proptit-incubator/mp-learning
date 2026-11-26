<script lang="ts">
  import QuickReferenceLibrary from '$features/lms/components/quick-reference-library.svelte';
  import QuickReferenceLearner from '$features/course/components/quick-reference-learner.svelte';
  import { page } from '$app/state';
  import { ZCourseQuickReferenceParam } from '@cio/utils/validation/course';
  import { currentOrg } from '$lib/utils/store/org';
  import { profile } from '$lib/utils/store/user';
  import { t } from '$lib/utils/functions/translations';
  import * as Page from '@cio/ui/base/page';
  import { Button } from '@cio/ui/base/button';
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';

  const focusedCourseId = $derived(page.url.searchParams.get('courseId'));
  const validCourseId = $derived(ZCourseQuickReferenceParam.safeParse({ courseId: focusedCourseId }).success);
</script>

<svelte:head>
  <title>{$t('quick_reference.title')} · MP Learning</title>
</svelte:head>

<Page.Root class="w-full gap-3 sm:gap-5">
  <Page.Header class="pt-3 sm:pt-7">
    <Page.HeaderContent class="gap-1 sm:gap-1.5">
      <Page.Eyebrow>{$t('lms_navigation.group_learning')}</Page.Eyebrow>
      <Page.Title>{$t('quick_reference.title')}</Page.Title>
      <Page.Subtitle>{$t('quick_reference.library_subtitle')}</Page.Subtitle>
    </Page.HeaderContent>
  </Page.Header>
  <Page.Body class="gap-2 sm:gap-4">
    {#snippet child()}
      <div class="mx-auto flex w-full max-w-3xl">
        <Button href={focusedCourseId === null ? '/lms/mylearning' : '/lms/quick-reference'} variant="outline" class="min-h-11">
          <ArrowLeft aria-hidden="true" />{focusedCourseId === null ? $t('lms_navigation.my_learning') : $t('quick_reference.title')}
        </Button>
      </div>
      {#if $currentOrg.id && $profile.id}
        {#if focusedCourseId === null}
          {#key `${$currentOrg.id}:${$profile.id}`}
            <QuickReferenceLibrary />
          {/key}
        {:else}
          <div class="mx-auto w-full max-w-3xl min-w-0">
            {#if validCourseId}
              {#key `${$currentOrg.id}:${$profile.id}:${focusedCourseId}`}
                <QuickReferenceLearner courseId={focusedCourseId} focused />
              {/key}
            {:else}
              <p class="ui:text-muted-foreground rounded-xl border border-dashed p-4 text-sm" role="status" data-testid="quick-reference-unavailable">
                {$t('quick_reference.unavailable')}
              </p>
            {/if}
          </div>
        {/if}
      {:else}
        <p role="status" class="ui:text-muted-foreground mx-auto w-full max-w-3xl text-sm">
          {$t('quick_reference.loading')}
        </p>
      {/if}
    {/snippet}
  </Page.Body>
</Page.Root>
