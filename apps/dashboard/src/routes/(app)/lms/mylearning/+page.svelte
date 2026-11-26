<script lang="ts">
  import { MyLearningPage } from '$features/lms/pages';
  import MyLearningPaths from '$features/lms/components/my-learning-paths.svelte';
  import MySavedLessons from '$features/lms/components/my-saved-lessons.svelte';
  import { currentOrg } from '$lib/utils/store/org';
  import { profile } from '$lib/utils/store/user';
  import { t } from '$lib/utils/functions/translations';
  import * as Page from '@cio/ui/base/page';
  import { Button } from '@cio/ui/base/button';
  import Bookmark from '@lucide/svelte/icons/bookmark';
  import CalendarDays from '@lucide/svelte/icons/calendar-days';
  import FileCheck from '@lucide/svelte/icons/file-check';
  import BookOpen from '@lucide/svelte/icons/book-open';
</script>

<svelte:head>
  <title>{$t('page_titles.my_learning')} · MP Learning</title>
</svelte:head>

<Page.Root class="w-full">
  <Page.Header>
    <Page.HeaderContent>
      <Page.Eyebrow>{$t('lms_navigation.group_learning')}</Page.Eyebrow>
      <Page.Title>{$t('lms_navigation.my_learning')}</Page.Title>
    </Page.HeaderContent>
  </Page.Header>
  <Page.Body>
    {#snippet child()}
      {#key `${$currentOrg.id}:${$profile.id}`}
        <MyLearningPage />
      {/key}
      <MyLearningPaths />
      <section class="space-y-2 border-t pt-4" aria-labelledby="my-learning-tools-title">
        <h2 id="my-learning-tools-title" class="ui:text-muted-foreground text-sm font-medium">
          {$t('lms_pages.my_learning_tools')}
        </h2>
        <div class="flex flex-wrap gap-1">
          <Button href="/lms/explore?saved=1" class="min-h-11" variant="ghost" testId="my-learning-saved">
            <Bookmark aria-hidden="true" />{$t('training_library.saved_list')}
          </Button>
          <Button
            href="/lms/quick-reference"
            class="min-h-11"
            variant="ghost"
            testId="my-learning-quick-reference"
          >
            <BookOpen aria-hidden="true" />{$t('quick_reference.title')}
          </Button>
          <Button href="/lms/agenda" class="min-h-11" variant="ghost" testId="my-learning-agenda">
            <CalendarDays aria-hidden="true" />{$t('learning_agenda.title')}
          </Button>
          <Button href="/lms/training-record" class="min-h-11" variant="ghost" testId="my-learning-training-record">
            <FileCheck aria-hidden="true" />{$t('training_record.title')}
          </Button>
        </div>
        {#if $currentOrg.id && $profile.id}
          {#key `${$currentOrg.id}:${$profile.id}`}
            <MySavedLessons />
          {/key}
        {/if}
      </section>
    {/snippet}
  </Page.Body>
</Page.Root>
