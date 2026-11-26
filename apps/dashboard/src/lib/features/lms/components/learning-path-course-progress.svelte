<script lang="ts">
  import { Progress } from '@cio/ui/base/progress';
  import { t } from '$lib/utils/functions/translations';

  let { completed, total }: { completed: number; total: number } = $props();
  const label = $derived($t('learning_paths.required_progress', { completed, total }));
</script>

<div class="min-w-0 space-y-1.5">
  <p class="ui:text-muted-foreground text-xs">{label}</p>
  <Progress aria-label={label} max={Math.max(total, 1)} value={completed} />
</div>
