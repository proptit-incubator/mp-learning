<script lang="ts">
  import { tick } from 'svelte';
  import CalendarDays from '@lucide/svelte/icons/calendar-days';
  import { Button } from '@cio/ui/base/button';
  import * as Dialog from '@cio/ui/base/dialog';
  import { t } from '$lib/utils/functions/translations';
  import { getIntlLocale } from '$lib/utils/functions/intl-locale';
  import { classroomio, type InferResponseType } from '$lib/utils/services/api';

  const endpoint = classroomio['learning-paths'][':pathId'].deadline[':employeeId'];
  type History = Extract<InferResponseType<typeof endpoint.$get>, { success: true }>['data'];
  let {
    pathId,
    employeeId,
    name,
    dueDate,
    dueRevision,
    onSaved
  }: {
    pathId: string;
    employeeId: string;
    name: string;
    dueDate: string | null;
    dueRevision: number;
    onSaved: () => void;
  } = $props();
  let open = $state(false);
  let trigger = $state<HTMLElement | null>(null);
  let expectedDueDate = $state<string | null>(null);
  let expectedRevision = $state(0);
  let date = $state('');
  let remove = $state(false);
  let reason = $state('');
  let saving = $state(false);
  let issue = $state<'error' | 'conflict' | null>(null);
  let history = $state<History | null>(null);
  let historyFailed = $state(false);
  let sequence = 0;

  function toVietnamInput(value: string | null) {
    if (!value) return '';
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23'
    }).formatToParts(new Date(value));
    const part = (key: Intl.DateTimeFormatPartTypes) => parts.find(({ type }) => type === key)?.value ?? '';
    return `${part('year')}-${part('month')}-${part('day')}T${part('hour')}:${part('minute')}`;
  }

  function display(value: string | null) {
    if (!value) return $t('learning_paths.deadline.no_due_date');
    return new Intl.DateTimeFormat(getIntlLocale(), {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Ho_Chi_Minh'
    }).format(new Date(value));
  }

  async function show() {
    expectedDueDate = dueDate ? new Date(dueDate).toISOString() : null;
    expectedRevision = dueRevision;
    date = toVietnamInput(dueDate);
    reason = '';
    remove = false;
    issue = null;
    history = null;
    historyFailed = false;
    const request = ++sequence;
    open = true;
    try {
      const response = await endpoint.$get({ param: { pathId, employeeId } });
      const payload = await response.json();
      if (request !== sequence) return;
      if (payload.success) history = payload.data;
      else historyFailed = true;
    } catch {
      if (request === sequence) historyFailed = true;
    }
  }

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (saving || (!remove && !date) || !reason.trim()) return;
    const resolved = remove
      ? null
      : expectedDueDate && date === toVietnamInput(expectedDueDate)
        ? new Date(expectedDueDate)
        : new Date(date + (date.length === 16 ? ':00' : '') + '+07:00');
    if (resolved && !Number.isFinite(resolved.getTime())) return;
    saving = true;
    issue = null;
    try {
      const response = await endpoint.$put({
        param: { pathId, employeeId },
        json: { dueDate: resolved?.toISOString() ?? null, expectedDueDate, expectedRevision, reason: reason.trim() }
      });
      if (!response.ok) {
        issue = response.status === 409 ? 'conflict' : 'error';
        return;
      }
      open = false;
      onSaved();
    } catch {
      issue = 'error';
    } finally {
      saving = false;
    }
  }
</script>

<Button
  type="button"
  variant="outline"
  size="sm"
  class="min-h-10"
  bind:ref={trigger}
  onclick={show}
  testId="learning-path-edit-deadline"
>
  <CalendarDays aria-hidden="true" />{$t('learning_paths.deadline.edit')}
</Button>

<Dialog.Root bind:open>
  <Dialog.Content
    onCloseAutoFocus={(event) => {
      event.preventDefault();
      void tick().then(() => trigger?.focus());
    }}
  >
    <Dialog.Header>
      <Dialog.Title>{$t('learning_paths.deadline.title')}</Dialog.Title>
      <Dialog.Description>{$t('learning_paths.deadline.help', { name })}</Dialog.Description>
    </Dialog.Header>
    <form class="grid gap-3" onsubmit={save}>
      <label class="grid gap-1 text-sm font-medium">
        {$t('learning_paths.deadline.input')}
        <input
          type="datetime-local"
          bind:value={date}
          disabled={remove || saving}
          required={!remove}
          class="ui:bg-card ui:focus-visible:ring-ring min-h-10 w-full min-w-0 rounded-md border px-3 text-base"
          data-testid="learning-path-deadline-date"
        />
      </label>
      {#if expectedDueDate}
        <label class="flex min-h-10 items-center gap-2 text-sm">
          <input type="checkbox" bind:checked={remove} disabled={saving} data-testid="learning-path-deadline-remove" />
          {$t('learning_paths.deadline.remove')}
        </label>
      {/if}
      <label class="grid gap-1 text-sm font-medium">
        {$t('learning_paths.deadline.reason')}
        <textarea
          bind:value={reason}
          rows="2"
          maxlength="300"
          required
          disabled={saving}
          class="ui:bg-card ui:focus-visible:ring-ring w-full min-w-0 rounded-md border px-3 py-2 text-base"
          data-testid="learning-path-deadline-reason"
        ></textarea>
      </label>
      {#if issue}<p role="alert" class="ui:text-danger-foreground text-sm">
          {$t('learning_paths.deadline.' + issue)}
        </p>{/if}
      <Dialog.Footer>
        <Button
          type="submit"
          class="min-h-10"
          loading={saving}
          disabled={saving || (!remove && !date) || !reason.trim()}
          testId="learning-path-deadline-save">{$t('learning_paths.deadline.save')}</Button
        >
      </Dialog.Footer>
    </form>
    {#if history?.length}
      <section class="max-h-36 overflow-auto border-t pt-3 text-sm" aria-label={$t('learning_paths.deadline.history')}>
        <h3 class="font-semibold">{$t('learning_paths.deadline.history')}</h3>
        <ul class="divide-y">
          {#each history as event (event.id)}
            <li class="min-w-0 py-2 break-words">
              <p class="font-medium">{display(event.previousDueDate)} → {display(event.dueDate)}</p>
              <p>{event.reason}</p>
              {#if event.changedByName}<p class="ui:text-muted-foreground text-xs">
                  {$t('learning_paths.deadline.changed_by', { name: event.changedByName })}
                </p>{/if}
              <p class="ui:text-muted-foreground text-xs">{display(event.changedAt)}</p>
            </li>
          {/each}
        </ul>
      </section>
    {:else if historyFailed}
      <p class="ui:text-muted-foreground text-sm">{$t('learning_paths.deadline.history_error')}</p>
    {/if}
  </Dialog.Content>
</Dialog.Root>
