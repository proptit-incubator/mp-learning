<script lang="ts">
  import * as Dialog from '@cio/ui/base/dialog';
  import * as DropdownMenu from '@cio/ui/base/dropdown-menu';
  import { Button } from '@cio/ui/base/button';
  import { InputField } from '@cio/ui/custom/input-field';
  import { TextareaField } from '@cio/ui/custom/textarea-field';
  import EllipsisIcon from '@lucide/svelte/icons/ellipsis';
  import { t } from '$lib/utils/functions/translations';
  import { PeopleApi } from '$features/course/api/people.svelte';

  type Props = {
    courseId: string;
    enrollment: { id: string; kind: string; status: string; dueDate: string | null };
    learnerName: string;
    testId?: string;
    onChanged?: () => void;
  };

  let { courseId, enrollment, learnerName, testId, onChanged }: Props = $props();

  const api = new PeopleApi();
  let dueDialogOpen = $state(false);
  let waiveDialogOpen = $state(false);
  let revokeDialogOpen = $state(false);
  let dueDraft = $state('');
  let waiveReason = $state('');
  let waiveExpires = $state('');

  function toLocalInput(value: string | null) {
    if (!value) return '';
    const date = new Date(value);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  async function saveDueDate() {
    const dueDate = dueDraft ? new Date(dueDraft).toISOString() : null;
    const result = await api.updateEnrollmentDueDate(courseId, enrollment.id, dueDate);
    if (!result) return;

    dueDialogOpen = false;
    onChanged?.();
  }

  async function saveWaiver() {
    if (!waiveReason.trim()) return;

    const expiresAt = waiveExpires ? new Date(waiveExpires).toISOString() : null;
    const result = await api.waiveEnrollment(courseId, enrollment.id, { reason: waiveReason.trim(), expiresAt });
    if (!result) return;

    waiveDialogOpen = false;
    onChanged?.();
  }

  async function cancelWaiver() {
    const result = await api.cancelEnrollmentWaiver(courseId, enrollment.id);
    if (!result) return;

    onChanged?.();
  }

  async function revoke() {
    const result = await api.revokeEnrollment(courseId, enrollment.id);
    if (!result) return;

    revokeDialogOpen = false;
    onChanged?.();
  }
</script>

<DropdownMenu.Root>
  <DropdownMenu.Trigger
    class="ui:hover:bg-muted rounded-md p-1"
    aria-label={$t('enrollment.actions.label')}
    data-testid={testId}
    onclick={(event) => event.stopPropagation()}
  >
    <EllipsisIcon size={14} />
  </DropdownMenu.Trigger>
  <DropdownMenu.Content align="end">
    {#if enrollment.kind === 'ASSIGNED'}
      <DropdownMenu.Item
        onclick={(event) => {
          event.stopPropagation();
          dueDraft = toLocalInput(enrollment.dueDate);
          dueDialogOpen = true;
        }}>{$t('enrollment.actions.change_due')}</DropdownMenu.Item
      >
      {#if enrollment.status === 'ACTIVE'}
        <DropdownMenu.Item
          onclick={(event) => {
            event.stopPropagation();
            waiveReason = '';
            waiveExpires = '';
            waiveDialogOpen = true;
          }}>{$t('enrollment.actions.waive')}</DropdownMenu.Item
        >
      {:else if enrollment.status === 'WAIVED'}
        <DropdownMenu.Item
          onclick={(event) => {
            event.stopPropagation();
            cancelWaiver();
          }}>{$t('enrollment.actions.cancel_waiver')}</DropdownMenu.Item
        >
      {/if}
    {/if}
    <DropdownMenu.Item
      class="text-red-600"
      onclick={(event) => {
        event.stopPropagation();
        revokeDialogOpen = true;
      }}>{$t('enrollment.actions.revoke')}</DropdownMenu.Item
    >
  </DropdownMenu.Content>
</DropdownMenu.Root>

<Dialog.Root bind:open={dueDialogOpen}>
  <Dialog.Content class="max-w-md">
    <Dialog.Header><Dialog.Title>{$t('enrollment.actions.change_due')} · {learnerName}</Dialog.Title></Dialog.Header>
    <InputField name="enrollment-due" type="datetime-local" label={$t('enrollment.due_date')} bind:value={dueDraft} />
    <Dialog.Footer>
      <Button size="sm" variant="outline" onclick={() => (dueDialogOpen = false)}>{$t('common.cancel')}</Button>
      <Button size="sm" onclick={saveDueDate} loading={api.isLoading}>{$t('common.save')}</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>

<Dialog.Root bind:open={waiveDialogOpen}>
  <Dialog.Content class="max-w-md">
    <Dialog.Header><Dialog.Title>{$t('enrollment.actions.waive')} · {learnerName}</Dialog.Title></Dialog.Header>
    <TextareaField
      name="enrollment-waive-reason"
      label={$t('enrollment.waive_reason')}
      bind:value={waiveReason}
      rows={3}
    />
    <InputField
      name="enrollment-waive-expires"
      type="date"
      label={$t('enrollment.waive_expires')}
      bind:value={waiveExpires}
    />
    <Dialog.Footer>
      <Button size="sm" variant="outline" onclick={() => (waiveDialogOpen = false)}>{$t('common.cancel')}</Button>
      <Button size="sm" onclick={saveWaiver} loading={api.isLoading} disabled={!waiveReason.trim()}
        >{$t('enrollment.actions.waive')}</Button
      >
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>

<Dialog.Root bind:open={revokeDialogOpen}>
  <Dialog.Content class="max-w-md">
    <Dialog.Header><Dialog.Title>{$t('enrollment.actions.revoke')}</Dialog.Title></Dialog.Header>
    <p class="text-sm">{$t('enrollment.actions.revoke_confirm', { name: learnerName })}</p>
    <Dialog.Footer>
      <Button size="sm" variant="outline" onclick={() => (revokeDialogOpen = false)}>{$t('common.cancel')}</Button>
      <Button size="sm" variant="destructive" onclick={revoke} loading={api.isLoading}
        >{$t('enrollment.actions.revoke')}</Button
      >
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
