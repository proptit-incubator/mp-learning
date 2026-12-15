<script lang="ts">
  import { Badge } from '@cio/ui/base/badge';
  import { t } from '$lib/utils/functions/translations';
  import { getIntlLocale } from '$lib/utils/functions/intl-locale';
  import { EnrollmentStateBadge } from '$features/enrollment';
  import EnrollmentActionsMenu from './enrollment-actions-menu.svelte';
  import type { CourseEnrollment } from '$features/course/utils/types';

  type Props = {
    courseId: string;
    learnerName: string;
    enrollments: CourseEnrollment[];
    canManage?: boolean;
    onChanged?: () => void;
  };

  let { courseId, learnerName, enrollments, canManage = true, onChanged }: Props = $props();

  const primary = $derived(enrollments.find((row) => row.kind === 'ASSIGNED') ?? enrollments[0] ?? null);

  function formatDate(value: string) {
    return new Intl.DateTimeFormat(getIntlLocale(), { dateStyle: 'medium' }).format(new Date(value));
  }
</script>

{#if primary}
  <div class="flex flex-wrap items-center gap-1.5 text-xs">
    <Badge variant={primary.kind === 'ASSIGNED' ? 'default' : 'outline'}>{$t(`enrollment.kind.${primary.kind}`)}</Badge>
    <EnrollmentStateBadge state={primary.state} />
    {#if canManage}
      <EnrollmentActionsMenu {courseId} enrollment={primary} {learnerName} {onChanged} />
    {/if}
  </div>
  <p class="ui:text-muted-foreground mt-1 text-xs">
    {#if primary.kind === 'ASSIGNED'}
      {#if primary.dueDate}{$t('enrollment.due')}: {formatDate(primary.dueDate)}{/if}
      {#if primary.batchLabel}
        · {$t('enrollment.batch')}: {primary.batchLabel}{/if}
      {#if primary.assignedByName}
        · {$t('enrollment.assigned_by', { name: primary.assignedByName })}{/if}
    {/if}
    {#if primary.validUntil}
      · {$t('enrollment.valid_until')}: {formatDate(primary.validUntil)}{/if}
  </p>
{:else}
  <span class="ui:text-muted-foreground text-xs">{$t('enrollment.no_enrollment')}</span>
{/if}
