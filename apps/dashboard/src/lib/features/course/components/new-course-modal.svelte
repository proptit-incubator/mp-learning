<script lang="ts">
  import { preventDefault } from '$lib/utils/functions/svelte';

  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { createCourseModal } from '../utils/store';
  import { TextareaField } from '@cio/ui/custom/textarea-field';
  import { InputField } from '@cio/ui/custom/input-field';
  import * as Dialog from '@cio/ui/base/dialog';
  import { Button } from '@cio/ui/base/button';
  import { Label } from '@cio/ui/base/label';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import { DEFAULT_COURSE_BANNER_IMAGE } from '@cio/ui';
  import PlusIcon from '@lucide/svelte/icons/plus';
  import ImageUpIcon from '@lucide/svelte/icons/image-up';
  import XIcon from '@lucide/svelte/icons/x';
  import { t } from '$lib/utils/functions/translations';
  import { uploadImage } from '$lib/utils/services/upload';
  import { snackbar } from '$features/ui/snackbar/store';
  import { currentOrg, currentOrgPath } from '$lib/utils/store/org';
  import { courseApi, courseTemplateApi } from '../api';
  import type { CourseTemplateCard } from '../utils/types';

  const BLANK_COURSE = 'blank';

  let selectedStart = $state<string>(BLANK_COURSE);
  let coverFile = $state<File | null>(null);
  let coverPreviewUrl = $state<string | null>(null);
  let isSubmitting = $state(false);
  let coverInput = $state<HTMLInputElement | null>(null);
  let listedOrgId = '';

  const templates = $derived<CourseTemplateCard[]>(
    courseTemplateApi.cards ? [...courseTemplateApi.cards.org, ...courseTemplateApi.cards.global] : []
  );
  const selectedTemplate = $derived(templates.find((template) => template.id === selectedStart));
  const open = $derived(new URLSearchParams(page.url.search).get('create') === 'true');

  $effect(() => {
    const organizationId = $currentOrg.id;
    if (!open || !organizationId || organizationId === listedOrgId) return;

    listedOrgId = organizationId;
    void courseTemplateApi.list();
  });

  function resetForm() {
    createCourseModal.update(() => ({
      title: '',
      description: '',
      type: '',
      emails: '',
      tutors: '',
      students: ''
    }));
    selectedStart = BLANK_COURSE;
    clearCover();
  }

  function onClose(redirectTo: string) {
    goto(redirectTo);
    resetForm();
  }

  function selectStart(startId: string) {
    const previousTemplate = selectedTemplate;
    selectedStart = startId;

    const nextTemplate = templates.find((template) => template.id === startId);
    const titleIsUntouched = !$createCourseModal.title || $createCourseModal.title === previousTemplate?.title;
    if (titleIsUntouched) {
      $createCourseModal.title = nextTemplate?.title ?? '';
    }
  }

  function handleCoverPicked(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      snackbar.error('courses.new_course_modal.cover_invalid');
      return;
    }

    clearCover();
    coverFile = file;
    coverPreviewUrl = URL.createObjectURL(file);
  }

  function clearCover() {
    if (coverPreviewUrl) URL.revokeObjectURL(coverPreviewUrl);

    coverFile = null;
    coverPreviewUrl = null;
  }

  async function applyCover(courseId: string) {
    if (!coverFile) return;

    try {
      const bannerImage = await uploadImage(coverFile);
      await courseApi.update(courseId, { bannerImage }, { showSuccessToast: false });
    } catch (error) {
      console.error('applyCover error:', error);
      snackbar.error('courses.new_course_modal.cover_upload_failed');
    }
  }

  async function createCourse() {
    if (isSubmitting) return;

    isSubmitting = true;
    try {
      if (selectedTemplate) {
        await courseTemplateApi.createCourse(
          selectedTemplate.id,
          $createCourseModal.title,
          selectedTemplate.title,
          applyCover
        );
        return;
      }

      await courseApi.create(
        {
          title: $createCourseModal.title,
          description: $createCourseModal.description
        },
        async (courseId) => {
          await applyCover(courseId);
          goto(resolve(`/courses/${courseId}/lessons`, {}));
        }
      );
    } finally {
      isSubmitting = false;
    }
  }
</script>

{#snippet startOption(startId: string, title: string, imageUrl: string | null)}
  {@const isSelected = selectedStart === startId}
  <button
    type="button"
    class="ui:bg-card flex w-36 shrink-0 flex-col overflow-hidden rounded-lg border text-left transition-shadow {isSelected
      ? 'ui:border-primary ui:ring-primary/30 ring-2'
      : 'ui:hover:border-primary/50'}"
    aria-pressed={isSelected}
    onclick={() => selectStart(startId)}
  >
    <span class="ui:bg-muted grid aspect-[16/9] w-full place-items-center overflow-hidden">
      {#if imageUrl}
        <img src={imageUrl} alt="" class="size-full object-cover" loading="lazy" />
      {:else}
        <PlusIcon class="ui:text-primary size-5" />
      {/if}
    </span>
    <span class="line-clamp-2 px-2.5 py-2 text-xs font-medium">{title}</span>
  </button>
{/snippet}

<Dialog.Root
  {open}
  onOpenChange={(isOpen) => {
    if (!isOpen) onClose(page.url.pathname);
  }}
>
  <Dialog.Content class="max-w-2xl!">
    <Dialog.Header>
      <Dialog.Title>{$t('courses.new_course_modal.heading')}</Dialog.Title>
    </Dialog.Header>
    <form class="flex min-w-0 flex-col gap-4" onsubmit={preventDefault(createCourse)}>
      <div class="flex min-w-0 flex-col gap-2">
        <div class="flex items-center justify-between gap-3">
          <Label>{$t('courses.new_course_modal.start_from')}</Label>
          <a href={`${$currentOrgPath}/courses/templates`} class="ui:text-primary text-xs font-medium hover:underline">
            {$t('course_templates.row.gallery')}
          </a>
        </div>
        <div class="flex gap-3 overflow-x-auto pb-1" data-testid="new-course-start-options">
          {@render startOption(BLANK_COURSE, $t('course_templates.row.blank'), null)}
          {#if !courseTemplateApi.cards}
            {#each [0, 1, 2] as index (index)}
              <Skeleton class="h-[116px] w-36 shrink-0 rounded-lg" />
            {/each}
          {:else}
            {#each templates as template (template.id)}
              {@render startOption(template.id, template.title, template.bannerImage || DEFAULT_COURSE_BANNER_IMAGE)}
            {/each}
          {/if}
        </div>
      </div>

      <InputField
        label={$t('courses.new_course_modal.course_name')}
        bind:value={$createCourseModal.title}
        placeholder={$t('courses.new_course_modal.course_name_placeholder')}
        className="w-full"
        isRequired={true}
        errorMessage={courseApi.errors.title ?? courseTemplateApi.errors.title}
        onInput={() => courseApi.clearError('title')}
        autoComplete={false}
      />

      {#if !selectedTemplate}
        <TextareaField
          label={$t('courses.new_course_modal.short_description')}
          bind:value={$createCourseModal.description}
          rows={3}
          placeholder={$t('courses.new_course_modal.short_description_placeholder')}
          isRequired={true}
          errorMessage={courseApi.errors.description}
          oninput={() => courseApi.clearError('description')}
          isAIEnabled={true}
          initAIPrompt="Write a 30 word description for a course titled: {$createCourseModal.title}"
        />
      {/if}

      <div class="flex flex-col gap-2">
        <Label>{$t('courses.new_course_modal.cover_label')}</Label>
        <input bind:this={coverInput} type="file" accept="image/*" class="hidden" onchange={handleCoverPicked} />
        {#if coverPreviewUrl}
          <div class="relative h-28 overflow-hidden rounded-lg border">
            <img src={coverPreviewUrl} alt="" class="size-full object-cover" />
            <Button
              type="button"
              size="icon-sm"
              variant="secondary"
              class="absolute top-2 right-2"
              aria-label={$t('courses.new_course_modal.cover_remove')}
              onclick={clearCover}
            >
              <XIcon class="size-4" />
            </Button>
          </div>
        {:else}
          <button
            type="button"
            class="ui:text-muted-foreground ui:hover:border-primary/50 ui:hover:text-foreground ui:border-input ui:bg-card flex h-28 flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-dashed text-sm transition-colors"
            onclick={() => coverInput?.click()}
          >
            <ImageUpIcon class="size-5" />
            {$t('courses.new_course_modal.cover_hint')}
          </button>
        {/if}
      </div>

      <Dialog.Footer>
        <Button type="submit" disabled={isSubmitting} loading={isSubmitting}>
          {$t('courses.new_course_modal.button')}
        </Button>
      </Dialog.Footer>
    </form>
  </Dialog.Content>
</Dialog.Root>
