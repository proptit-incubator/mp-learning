<script lang="ts">
  import EyeIcon from '@lucide/svelte/icons/eye';
  import { Button } from '@cio/ui/base/button';
  import { beforeNavigate } from '$app/navigation';
  import { t } from '$lib/utils/functions/translations';
  import { studentPreviewCourseId } from '$lib/utils/store/org';
  import { stopStudentPreview } from '$features/course/utils/course-preview';

  interface Props {
    courseId: string;
  }

  let { courseId }: Props = $props();

  beforeNavigate(({ to }) => {
    const nextPath = to?.url.pathname ?? '';
    if (nextPath.startsWith(`/courses/${courseId}`)) return;

    studentPreviewCourseId.set(null);
  });
</script>

<div
  class="ui:bg-primary ui:text-primary-foreground ui:z-app-bar sticky top-0 flex items-center justify-between gap-3 px-4 py-2 text-sm"
  role="status"
  data-testid="course-student-preview-banner"
>
  <span class="flex min-w-0 items-center gap-2">
    <EyeIcon class="custom size-4 shrink-0" />
    <span class="truncate">{$t('course.view_as_student.banner')}</span>
  </span>
  <Button
    size="xs"
    variant="secondary"
    testId="course-student-preview-exit"
    onclick={() => stopStudentPreview(courseId)}
  >
    {$t('course.view_as_student.exit')}
  </Button>
</div>
