<script lang="ts">
  import { onDestroy } from 'svelte';
  import * as Dialog from '@cio/ui/base/dialog';
  import * as Field from '@cio/ui/base/field';
  import { Button } from '@cio/ui/base/button';
  import { Input } from '@cio/ui/base/input';
  import { Textarea } from '@cio/ui/base/textarea';
  import { ZPracticeCallReassign } from '@cio/utils/validation/practice';
  import { practiceApi } from '$features/practice/api/practice.svelte';
  import { t } from '$lib/utils/functions/translations';
  import type { PracticeCallDetail } from '$features/practice/utils/types';

  interface Props {
    call: PracticeCallDetail;
    isCurrent: (call: PracticeCallDetail) => boolean;
  }

  let { call, isCurrent }: Props = $props();
  const fieldId = $props.id();
  let open = $state(false);
  let submitting = $state(false);
  let dueDate = $state('');
  let note = $state('');
  let error = $state('');
  let assigned = $state<number | null>(null);
  let disposed = false;

  onDestroy(() => {
    disposed = true;
  });

  function handleOpenChange(nextOpen: boolean) {
    if (submitting) return;

    if (nextOpen) {
      if (!isCurrent(call) || practiceApi.isAssigning) return;

      dueDate = '';
      note = '';
      error = '';
      assigned = null;
    }

    open = nextOpen;
  }

  async function submit() {
    if (!open || submitting || assigned !== null || practiceApi.isAssigning || !isCurrent(call)) return;

    const target = call;
    const parsed = ZPracticeCallReassign.safeParse({
      dueDate: dueDate || null,
      note
    });
    if (!parsed.success) {
      error = 'practice.reassign.invalid';
      return;
    }

    const stillCurrent = () => !disposed && isCurrent(target);
    error = '';
    submitting = true;
    try {
      const result = await practiceApi.reassignCall(target.id, parsed.data, stillCurrent);
      if (!stillCurrent()) return;

      if (result === null) {
        error = 'practice.assign.failed';
        return;
      }

      assigned = result;
    } catch {
      if (stillCurrent()) error = 'practice.assign.failed';
    } finally {
      if (!disposed) submitting = false;
    }
  }
</script>

<Dialog.Root {open} onOpenChange={handleOpenChange}>
  <Dialog.Trigger disabled={!isCurrent(call) || practiceApi.isAssigning}>
    {#snippet child({ props })}
      <Button {...props} size="xs" variant="ghost" testId="practice-assign-again">
        {$t('practice.assign.again')}
      </Button>
    {/snippet}
  </Dialog.Trigger>
  <Dialog.Content
    class="max-h-[90dvh] w-[95%]! min-w-0! max-w-md! grid-cols-[minmax(0,1fr)] overflow-x-hidden overflow-y-auto"
    showCloseButton={!submitting}
    onEscapeKeydown={(event) => submitting && event.preventDefault()}
    onInteractOutside={(event) => submitting && event.preventDefault()}
  >
    <Dialog.Header class="min-w-0 pr-4">
      <Dialog.Title>{$t('practice.assign.again')}</Dialog.Title>
      <Dialog.Description>{$t('practice.reassign.description')}</Dialog.Description>
    </Dialog.Header>

    <div class="ui:bg-muted/50 min-w-0 rounded-lg p-3">
      <dl class="grid gap-2 text-sm">
        <div>
          <dt class="ui:text-muted-foreground text-xs">{$t('practice.reassign.learner')}</dt>
          <dd class="font-medium break-words">
            {call.learner?.name || call.learner?.email || $t('practice.call_info.unknown_employee')}
          </dd>
        </div>
        <div>
          <dt class="ui:text-muted-foreground text-xs">{$t('practice.reassign.scenario')}</dt>
          <dd class="font-medium break-words">{call.scenario.title}</dd>
        </div>
      </dl>
    </div>

    <Field.Group class="min-w-0">
      <Field.Field>
        <Field.Label for={`${fieldId}-date`}>{$t('practice.reassign.due_date')}</Field.Label>
        <Input id={`${fieldId}-date`} type="date" bind:value={dueDate} disabled={submitting || assigned !== null} />
        <Field.Description>{$t('practice.reassign.due_date_hint')}</Field.Description>
      </Field.Field>
      <Field.Field>
        <Field.Label for={`${fieldId}-note`}>{$t('practice.reassign.note')}</Field.Label>
        <Textarea
          id={`${fieldId}-note`}
          bind:value={note}
          rows={3}
          maxlength={500}
          disabled={submitting || assigned !== null}
        />
      </Field.Field>
    </Field.Group>

    <Dialog.Footer sticky class="flex-col! items-stretch!">
      {#if error}
        <p class="ui:text-destructive text-sm" role="alert">{$t(error)}</p>
      {/if}
      {#if assigned !== null}
        <p class="text-sm font-medium" role="status">
          {$t(assigned > 0 ? 'practice.assign.done' : 'practice.assign.already')}
        </p>
      {/if}
      <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button size="sm" variant="outline" disabled={submitting} onclick={() => handleOpenChange(false)}>
          {$t(assigned !== null ? 'practice.reassign.close' : 'common.cancel')}
        </Button>
        {#if assigned === null}
          <Button
            size="sm"
            loading={submitting}
            disabled={!isCurrent(call) || practiceApi.isAssigning || submitting}
            onclick={submit}
            testId="practice-assign-again-confirm"
          >
            {$t('practice.reassign.confirm')}
          </Button>
        {/if}
      </div>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
