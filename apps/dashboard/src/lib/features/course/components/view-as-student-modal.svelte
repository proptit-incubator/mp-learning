<script lang="ts">
  import EyeIcon from '@lucide/svelte/icons/eye';
  import { Button } from '@cio/ui/base/button';
  import * as Dialog from '@cio/ui/base/dialog';
  import { t } from '$lib/utils/functions/translations';
  import { copyCourseShareUrl, startStudentPreview } from '$features/course/utils/course-preview';

  interface Props {
    open?: boolean;
    courseId?: string | null;
  }

  let { open = $bindable(false), courseId = null }: Props = $props();

  async function handleCopyLink() {
    if (!courseId) return;

    await copyCourseShareUrl(courseId);
  }

  async function handleStartPreview() {
    if (!courseId) return;

    open = false;
    await startStudentPreview(courseId);
  }
</script>

<Dialog.Root bind:open>
  <Dialog.Content class="w-[calc(100%-2rem)] max-w-xl! p-4">
    <Dialog.Header>
      <Dialog.Title>{$t('course.view_as_student.title')}</Dialog.Title>
      <Dialog.Description>{$t('course.view_as_student.description')}</Dialog.Description>
    </Dialog.Header>

    <div class="ui:bg-facet relative my-4 grid aspect-[16/7] place-items-center overflow-hidden rounded-lg">
      <span
        class="grid size-14 place-items-center rounded-2xl bg-white/15 text-white ring-1 ring-white/30 backdrop-blur"
      >
        <EyeIcon class="custom size-6" />
      </span>
    </div>

    <Dialog.Footer>
      <Button size="sm" variant="secondary" onclick={handleCopyLink} disabled={!courseId}>
        {$t('course.view_as_student.copy_link')}
      </Button>
      <Button size="sm" testId="course-view-as-student-start" onclick={handleStartPreview} disabled={!courseId}>
        {$t('course.view_as_student.start_preview')}
      </Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
