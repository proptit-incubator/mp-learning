<script lang="ts">
  import { Badge } from '@cio/ui/base/badge';
  import { t } from '$lib/utils/functions/translations';
  import CircleCheck from '@lucide/svelte/icons/circle-check';
  import Clock from '@lucide/svelte/icons/clock';
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert';

  let { state }: { state: 'completed' | 'renewing' | 'overdue' | 'active' | 'dueSoon' } = $props();
  const labels = {
    completed: 'learning_paths.state.completed',
    renewing: 'learning_paths.renewal_required',
    overdue: 'learning_paths.overdue',
    active: 'learning_paths.admin.assigned_status',
    dueSoon: 'learning_paths.report.metric_dueSoon'
  } as const;
  const tone = {
    completed: 'success',
    renewing: 'warning',
    overdue: 'warning',
    active: 'info',
    dueSoon: 'warning'
  } as const;
</script>

<Badge variant={tone[state]}>
  {#if state === 'completed'}<CircleCheck aria-hidden="true" />
  {:else if state === 'active'}<Clock aria-hidden="true" />
  {:else}<TriangleAlert aria-hidden="true" />{/if}
  {$t(labels[state])}
</Badge>
