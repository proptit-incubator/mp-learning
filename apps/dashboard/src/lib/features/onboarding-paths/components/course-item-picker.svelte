<script lang="ts">
  import * as Popover from '@cio/ui/base/popover';
  import { Button } from '@cio/ui/base/button';
  import { Badge } from '@cio/ui/base/badge';
  import { Spinner } from '@cio/ui/base/spinner';
  import { Search } from '@cio/ui/custom/search';
  import BookOpenIcon from '@lucide/svelte/icons/book-open';

  import CourseCover from '$features/course/components/course-cover.svelte';
  import { DebouncedSearch } from '$lib/utils/functions/debounced-search.svelte';
  import { t } from '$lib/utils/functions/translations';
  import { classroomio } from '$lib/utils/services/api';
  import type { OnboardingPathCourseOption } from '../utils/types';

  interface Props {
    usedCourseIds: Set<string>;
    disabled?: boolean;
    onpick: (course: OnboardingPathCourseOption) => void;
  }

  let { usedCourseIds, disabled = false, onpick }: Props = $props();

  let open = $state(false);
  let courses = $state<OnboardingPathCourseOption[]>([]);
  let searching = $state(false);
  let requestSequence = 0;

  const search = new DebouncedSearch({ onApply: (value) => void loadCourses(value) });
  const available = $derived(courses.filter((course) => !usedCourseIds.has(course.id)));

  async function loadCourses(term: string) {
    const sequence = ++requestSequence;
    searching = true;
    try {
      const response = await classroomio.organization.courses.$get({
        query: { search: term || undefined, page: '1', limit: '50' }
      });
      const body = await response.json();
      if (sequence === requestSequence) courses = body.success ? body.data : [];
    } finally {
      if (sequence === requestSequence) searching = false;
    }
  }

  function handleOpenChange(next: boolean) {
    open = next;
    if (next) void loadCourses(search.applied);
  }

  function pick(course: OnboardingPathCourseOption) {
    onpick(course);
    open = false;
  }
</script>

<Popover.Root {open} onOpenChange={handleOpenChange}>
  <Popover.Trigger>
    {#snippet child({ props })}
      <Button {...props} variant="outline" size="sm" {disabled}>
        <BookOpenIcon size={14} />
        {$t('onboarding_paths.structure.add_course')}
      </Button>
    {/snippet}
  </Popover.Trigger>
  <Popover.Content class="w-96 p-2" align="start">
    <Search
      class="mb-2 w-full! max-w-none!"
      placeholder={$t('onboarding_paths.structure.search_courses')}
      value={search.draft}
      onValueChange={(value) => search.input(value)}
    />
    {#if searching && courses.length === 0}
      <div class="flex justify-center py-6"><Spinner /></div>
    {:else if available.length === 0}
      <p class="ui:text-muted-foreground px-2 py-6 text-center text-sm">
        {$t('onboarding_paths.structure.no_courses')}
      </p>
    {:else}
      <ul class="max-h-72 overflow-y-auto" aria-busy={searching}>
        {#each available as course (course.id)}
          <li>
            <button
              type="button"
              class="ui:hover:bg-muted flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left text-sm"
              onclick={() => pick(course)}
            >
              <CourseCover title={course.title} src={course.bannerImage} class="h-8 w-12 shrink-0 rounded" />
              <span class="min-w-0 flex-1 truncate">{course.title}</span>
              {#if !course.isPublished}
                <Badge variant="secondary">{$t('onboarding_paths.structure.unpublished')}</Badge>
              {/if}
            </button>
          </li>
        {/each}
      </ul>
    {/if}
  </Popover.Content>
</Popover.Root>
