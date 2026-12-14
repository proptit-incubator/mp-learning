<script lang="ts">
  import { Button } from '@cio/ui/base/button';
  import { Textarea } from '@cio/ui/base/textarea';
  import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
  import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
  import ClipboardPasteIcon from '@lucide/svelte/icons/clipboard-paste';
  import UserCheckIcon from '@lucide/svelte/icons/user-check';

  import { t } from '$lib/utils/functions/translations';
  import { EmployeeMatchApi } from '../api/employee-match.svelte';
  import { parsePastedIdentifiers } from '../utils/employee-utils';

  interface Props {
    /** Employees already on the list being added to; they are shown but not added again. */
    excludeIds?: ReadonlySet<string>;
    /** Translation key of the confirm button; receives `{count}`. */
    confirmKey: string;
    busy?: boolean;
    onconfirm: (employeeIds: string[]) => Promise<boolean | void> | boolean | void;
  }

  let { excludeIds = new Set<string>(), confirmKey, busy = false, onconfirm }: Props = $props();

  const api = new EmployeeMatchApi();
  let text = $state('');

  const identifiers = $derived(parsePastedIdentifiers(text));
  const matched = $derived(api.result?.matched ?? []);
  const addable = $derived(matched.filter((employee) => !excludeIds.has(employee.id)));
  const alreadyIn = $derived(matched.length - addable.length);
  const unmatched = $derived(api.result?.unmatched ?? []);

  async function check() {
    await api.match(identifiers);
  }

  async function confirm() {
    const outcome = await onconfirm(addable.map((employee) => employee.id));
    if (outcome === false) return;

    text = '';
    api.reset();
  }
</script>

<div class="space-y-3" data-testid="employee-paste-matcher">
  <div class="space-y-1.5">
    <Textarea
      bind:value={text}
      oninput={() => api.reset()}
      rows={5}
      placeholder={$t('employee_paste.placeholder')}
      aria-label={$t('employee_paste.label')}
      class="font-mono text-xs"
      data-testid="employee-paste-input"
    />
    <div class="ui:text-muted-foreground flex flex-wrap items-center justify-between gap-2 text-xs">
      <span>{$t('employee_paste.hint')}</span>
      {#if identifiers.length}
        <span class="tabular-nums">{$t('employee_paste.detected', { count: identifiers.length })}</span>
      {/if}
    </div>
  </div>

  {#if !api.result}
    <Button
      variant="secondary"
      size="sm"
      onclick={check}
      loading={api.matching}
      disabled={!identifiers.length}
      testId="employee-paste-check"
    >
      <ClipboardPasteIcon size={14} />
      {$t('employee_paste.check')}
    </Button>
  {:else}
    <div class="space-y-2">
      <div class="grid gap-2 sm:grid-cols-3">
        <div class="ui:bg-success-soft ui:text-success-foreground flex items-center gap-2 rounded-lg px-3 py-2 text-xs">
          <CircleCheckIcon size={16} class="custom shrink-0" />
          <span><strong class="text-base tabular-nums">{addable.length}</strong> {$t('employee_paste.found')}</span>
        </div>
        <div class="ui:bg-muted ui:text-muted-foreground flex items-center gap-2 rounded-lg px-3 py-2 text-xs">
          <UserCheckIcon size={16} class="custom shrink-0" />
          <span><strong class="text-base tabular-nums">{alreadyIn}</strong> {$t('employee_paste.already_in')}</span>
        </div>
        <div
          class="flex items-center gap-2 rounded-lg px-3 py-2 text-xs {unmatched.length
            ? 'ui:bg-danger-soft ui:text-danger-foreground'
            : 'ui:bg-muted ui:text-muted-foreground'}"
        >
          <CircleAlertIcon size={16} class="custom shrink-0" />
          <span
            ><strong class="text-base tabular-nums">{unmatched.length}</strong> {$t('employee_paste.not_found')}</span
          >
        </div>
      </div>

      {#if addable.length}
        <ul class="max-h-44 divide-y overflow-y-auto rounded-md border text-sm">
          {#each addable as employee (employee.id)}
            <li class="flex items-center gap-2 px-3 py-1.5">
              <span class="min-w-0 flex-1 truncate">{employee.fullname}</span>
              <span class="ui:text-muted-foreground min-w-0 truncate text-xs">{employee.email}</span>
            </li>
          {/each}
        </ul>
      {/if}

      {#if unmatched.length}
        <div class="rounded-md border border-dashed border-rose-300 p-2.5 dark:border-rose-500/40">
          <p class="ui:text-danger-foreground mb-1.5 text-xs font-medium">{$t('employee_paste.unmatched_title')}</p>
          <div class="flex max-h-24 flex-wrap gap-1 overflow-y-auto">
            {#each unmatched as entry (entry)}
              <span class="ui:bg-danger-soft ui:text-danger-foreground rounded px-1.5 py-0.5 font-mono text-[11px]"
                >{entry}</span
              >
            {/each}
          </div>
        </div>
      {/if}

      <div class="flex flex-wrap justify-end gap-2">
        <Button variant="outline" size="sm" onclick={() => api.reset()}>{$t('employee_paste.edit')}</Button>
        <Button size="sm" onclick={confirm} loading={busy} disabled={!addable.length} testId="employee-paste-confirm">
          {$t(confirmKey, { count: addable.length })}
        </Button>
      </div>
    </div>
  {/if}
</div>
