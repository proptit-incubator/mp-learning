<script lang="ts">
  import * as Dialog from '@cio/ui/base/dialog';
  import * as Field from '@cio/ui/base/field';
  import { Button } from '@cio/ui/base/button';
  import { Input } from '@cio/ui/base/input';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import ClipboardPasteIcon from '@lucide/svelte/icons/clipboard-paste';
  import SearchIcon from '@lucide/svelte/icons/search';
  import XIcon from '@lucide/svelte/icons/x';

  import EmployeePasteMatcher from '$features/employees/components/employee-paste-matcher.svelte';

  import { t } from '$lib/utils/functions/translations';
  import { classroomio } from '$lib/utils/services/api';
  import { onboardingPathsApi } from '../api/onboarding-paths.svelte';
  import { formatDueDay } from '../utils/onboarding-path-utils';
  import type { OnboardingPathMember } from '../utils/types';

  interface Props {
    open: boolean;
    pathId: string;
    pathTitle: string;
    members: OnboardingPathMember[] | null;
    onchange: () => Promise<void>;
  }

  interface Candidate {
    id: string;
    fullname: string;
    employeeCode: string;
    jobTitle: string;
  }

  let { open = $bindable(), pathId, pathTitle, members, onchange }: Props = $props();

  let search = $state('');
  let dueDay = $state('');
  let candidates = $state<Candidate[]>([]);
  let searching = $state(false);
  let searchSequence = 0;
  let addMode = $state<'search' | 'paste'>('search');

  const memberIds = $derived(new Set(members?.map((member) => member.employeeId) ?? []));
  const addable = $derived(candidates.filter((candidate) => !memberIds.has(candidate.id)));
  const today = new Date().toISOString().slice(0, 10);

  $effect(() => {
    const term = search.trim();
    if (!open) return;

    const timer = setTimeout(() => void findCandidates(term), 250);

    return () => clearTimeout(timer);
  });

  async function findCandidates(term: string) {
    const sequence = ++searchSequence;
    searching = true;
    try {
      const response = await classroomio.employees.$get({
        query: { search: term, jobTitle: undefined, department: '', status: 'ACTIVE', page: '1', limit: '50' }
      });
      const body = await response.json();
      if (sequence !== searchSequence) return;

      candidates = body.success
        ? body.data.rows.map((row) => ({
            id: row.id,
            fullname: row.fullname,
            employeeCode: row.employeeCode,
            jobTitle: row.jobTitle
          }))
        : [];
    } finally {
      if (sequence === searchSequence) searching = false;
    }
  }

  async function change(add: string[], remove: string[]): Promise<boolean> {
    const dueDate = add.length ? dueDay || null : undefined;
    const saved = await onboardingPathsApi.updateMembers(pathId, { add, remove, dueDate });
    if (saved) await onchange();

    return saved;
  }
</script>

<Dialog.Root bind:open>
  <Dialog.Content class="max-h-[92vh] w-[95%] max-w-3xl! overflow-y-auto">
    <Dialog.Header>
      <Dialog.Title>{$t('onboarding_paths.members.dialog_title', { path: pathTitle })}</Dialog.Title>
      <Dialog.Description>{$t('onboarding_paths.members.dialog_description')}</Dialog.Description>
    </Dialog.Header>

    <Field.Field class="max-w-xs">
      <Field.Label>{$t('onboarding_paths.members.due_date')}</Field.Label>
      <Input type="date" bind:value={dueDay} min={today} />
      <Field.Description>{$t('onboarding_paths.members.due_date_hint')}</Field.Description>
    </Field.Field>

    <div class="grid gap-4 md:grid-cols-2">
      <section class="min-w-0">
        <h3 class="mb-2 text-sm font-medium">
          {$t('onboarding_paths.members.current', { count: members?.length ?? 0 })}
        </h3>
        {#if members === null}
          <Skeleton class="h-40 w-full" />
        {:else if members.length === 0}
          <p class="ui:text-muted-foreground rounded-md border border-dashed px-3 py-8 text-center text-sm">
            {$t('onboarding_paths.members.none')}
          </p>
        {:else}
          <ul class="max-h-80 divide-y overflow-y-auto rounded-md border">
            {#each members as member (member.employeeId)}
              <li class="flex items-center gap-2 px-3 py-2 text-sm">
                <span class="min-w-0 flex-1">
                  <span class="block truncate">{member.fullname}</span>
                  <span class="ui:text-muted-foreground block truncate text-xs">
                    {member.employeeCode}{member.dueDate
                      ? ` · ${$t('onboarding_paths.members.due_on', { date: formatDueDay(member.dueDate) })}`
                      : ''}
                  </span>
                </span>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={$t('onboarding_paths.members.remove', { name: member.fullname })}
                  disabled={onboardingPathsApi.isSaving}
                  onclick={() => change([], [member.employeeId])}
                >
                  <XIcon size={14} />
                </Button>
              </li>
            {/each}
          </ul>
        {/if}
      </section>

      <section class="min-w-0">
        <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h3 class="text-sm font-medium">{$t('onboarding_paths.members.add_title')}</h3>
          <div class="ui:bg-muted inline-flex rounded-lg p-0.5" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={addMode === 'search'}
              class="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium {addMode === 'search'
                ? 'ui:bg-card shadow-sm'
                : 'ui:text-muted-foreground'}"
              onclick={() => (addMode = 'search')}
            >
              <SearchIcon size={12} />{$t('employee_paste.mode_search')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={addMode === 'paste'}
              class="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium {addMode === 'paste'
                ? 'ui:bg-card shadow-sm'
                : 'ui:text-muted-foreground'}"
              onclick={() => (addMode = 'paste')}
              data-testid="onboarding-path-paste-mode"
            >
              <ClipboardPasteIcon size={12} />{$t('employee_paste.mode_paste')}
            </button>
          </div>
        </div>
        {#if addMode === 'paste'}
          <EmployeePasteMatcher
            excludeIds={memberIds}
            confirmKey="employee_paste.add_to_path"
            busy={onboardingPathsApi.isSaving}
            onconfirm={(employeeIds) => change(employeeIds, [])}
          />
        {:else}
          <Input bind:value={search} placeholder={$t('onboarding_paths.members.search')} class="mb-2" />
          {#if searching && candidates.length === 0}
            <Skeleton class="h-40 w-full" />
          {:else if addable.length === 0}
            <p class="ui:text-muted-foreground px-3 py-8 text-center text-sm">
              {$t('onboarding_paths.members.no_results')}
            </p>
          {:else}
            <ul class="max-h-72 divide-y overflow-y-auto rounded-md border">
              {#each addable as candidate (candidate.id)}
                <li class="flex items-center gap-2 px-3 py-2 text-sm">
                  <span class="min-w-0 flex-1">
                    <span class="block truncate">{candidate.fullname}</span>
                    <span class="ui:text-muted-foreground block truncate text-xs"
                      >{candidate.employeeCode}{candidate.jobTitle ? ` · ${candidate.jobTitle}` : ''}</span
                    >
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={onboardingPathsApi.isSaving}
                    onclick={() => change([candidate.id], [])}
                  >
                    {$t('onboarding_paths.members.add')}
                  </Button>
                </li>
              {/each}
            </ul>
            <Button
              variant="ghost"
              size="sm"
              class="mt-2"
              loading={onboardingPathsApi.isSaving}
              onclick={() =>
                change(
                  addable.map((candidate) => candidate.id),
                  []
                )}
            >
              {$t('onboarding_paths.members.add_all', { count: addable.length })}
            </Button>
          {/if}
        {/if}
      </section>
    </div>
  </Dialog.Content>
</Dialog.Root>
