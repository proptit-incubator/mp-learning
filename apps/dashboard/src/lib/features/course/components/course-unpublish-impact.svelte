<script lang="ts">
  import { onMount } from 'svelte';
  import { resolve } from '$app/paths';
  import { Button } from '@cio/ui/base/button';
  import { t } from '$lib/utils/functions/translations';
  import { CourseUnpublishImpactApi } from '../api/course-unpublish-impact.svelte';

  let { courseId, organizationId }: { courseId: string; organizationId: string } = $props();
  const api = new CourseUnpublishImpactApi();
  const prefix = 'course.navItem.settings.unpublish_impact';

  onMount(() => {
    void api.load(courseId, organizationId);
    return () => api.cancel();
  });
</script>

<section class="ui:border-border grid min-w-0 gap-3 rounded-lg border p-3" aria-labelledby="unpublish-impact-heading">
  <div class="space-y-1">
    <h3 id="unpublish-impact-heading" class="text-sm font-semibold">{$t(`${prefix}.title`)}</h3>
    <p class="ui:text-muted-foreground text-sm">{$t(`${prefix}.description`)}</p>
  </div>

  {#if api.loadState === 'loading'}
    <p role="status" class="ui:text-muted-foreground text-sm">{$t(`${prefix}.loading`)}</p>
  {:else if api.loadState === 'error'}
    <div class="space-y-2">
      <p role="alert" class="ui:text-destructive text-sm">{$t(`${prefix}.load_error`)}</p>
      <Button type="button" variant="outline" size="sm" onclick={() => api.load(courseId, organizationId)}>
        {$t(`${prefix}.retry`)}
      </Button>
    </div>
  {:else if api.impact}
    <dl class="ui:bg-muted grid gap-3 rounded-md p-3 sm:grid-cols-2" aria-live="polite">
      <div class="min-w-0">
        <dt class="ui:text-muted-foreground text-xs">{$t(`${prefix}.active_learners`)}</dt>
        <dd class="text-lg font-semibold tabular-nums">{api.impact.activeLearners}</dd>
      </div>
      <div class="min-w-0">
        <dt class="ui:text-muted-foreground text-xs">{$t(`${prefix}.required_paths`)}</dt>
        <dd class="text-lg font-semibold tabular-nums">{api.impact.requiredPaths}</dd>
      </div>
    </dl>
    {#if api.impact.requiredPaths > 0}
      <Button href={resolve('/lms/employees', {})} target="_blank" rel="noopener noreferrer" variant="outline" size="sm" class="w-fit max-w-full whitespace-normal">
        {$t(`${prefix}.review_paths`)}
      </Button>
    {/if}
  {/if}

  <p class="ui:text-muted-foreground text-xs">{$t(`${prefix}.history`)}</p>
  <p class="text-sm" aria-live="polite">{$t(`${prefix}.saved_status`)}</p>
</section>
