<script lang="ts">
  import Bookmark from '@lucide/svelte/icons/bookmark';
  import { Button } from '@cio/ui/base/button';
  import { classroomio } from '$lib/utils/services/api';
  import { t } from '$lib/utils/functions/translations';
  import { currentOrg } from '$lib/utils/store/org';
  import { profile } from '$lib/utils/store/user';

  let {
    course,
    onChanged,
    class: className
  }: { course: { id: string; saved: boolean }; onChanged?: () => void; class?: string } = $props();
  const scope = $derived(`${$currentOrg.id}:${$profile.id}:${course.id}`);
  let local = $state<{ scope: string; saved: boolean } | null>(null);
  const saved = $derived(local?.scope === scope ? local.saved : course.saved);
  let pending = $state(false);
  let failed = $state(false);

  async function toggle() {
    if (pending) return;
    const requestScope = scope;
    const next = !saved;
    failed = false;
    pending = true;
    try {
      const response = await classroomio.organization.courses.library[':courseId'].saved.$put({
        param: { courseId: course.id },
        json: { saved: next }
      });
      if (scope !== requestScope) return;
      if (!response.ok) throw new Error('Save request failed');
      local = { scope, saved: next };
      onChanged?.();
    } catch {
      if (scope === requestScope) failed = true;
    } finally {
      pending = false;
    }
  }
</script>

<Button
  type="button"
  size="sm"
  variant="outline"
  class={'min-h-10 ' + (className ?? '')}
  loading={pending}
  disabled={pending}
  aria-pressed={saved}
  testId="library-save-course"
  onclick={toggle}
>
  <Bookmark class={saved ? 'fill-current' : ''} aria-hidden="true" />
  {$t(saved ? 'training_library.saved' : 'training_library.save')}
</Button>
{#if failed}<p class="ui:text-danger-foreground mt-2 text-sm" role="alert">{$t('training_library.save_failed')}</p>{/if}
