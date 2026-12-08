<script lang="ts">
  import * as Dialog from '@cio/ui/base/dialog';
  import { Button } from '@cio/ui/base/button';
  import { Input } from '@cio/ui/base/input';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import XIcon from '@lucide/svelte/icons/x';

  import { t } from '$lib/utils/functions/translations';
  import { classroomio } from '$lib/utils/services/api';
  import { skillsApi } from '../api/skills.svelte';
  import type { JobRole, JobRoleDetail } from '../utils/types';

  interface Props {
    open: boolean;
    role: JobRole;
  }

  interface Candidate {
    id: string;
    fullname: string;
    employeeCode: string;
    jobTitle: string;
  }

  let { open = $bindable(), role }: Props = $props();

  let detail = $state<JobRoleDetail | null>(null);
  let search = $state('');
  let candidates = $state<Candidate[]>([]);
  let searching = $state(false);
  let searchSequence = 0;

  const memberIds = $derived(new Set(detail?.employees.map((employee) => employee.id) ?? []));
  const addable = $derived(candidates.filter((candidate) => !memberIds.has(candidate.id)));

  $effect(() => {
    if (!open) return;

    void loadDetail();
  });

  $effect(() => {
    const term = search.trim();
    if (!open) return;

    const timer = setTimeout(() => void findCandidates(term), 250);

    return () => clearTimeout(timer);
  });

  async function loadDetail() {
    detail = await skillsApi.getRole(role.id);
  }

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

  async function change(add: string[], remove: string[]) {
    const saved = await skillsApi.setRoleEmployees(role.id, add, remove);
    if (saved) await loadDetail();
  }
</script>

<Dialog.Root bind:open>
  <Dialog.Content class="max-h-[92vh] w-[95%] max-w-3xl! overflow-y-auto">
    <Dialog.Header>
      <Dialog.Title>{$t('skills.roles.members.title', { role: role.name })}</Dialog.Title>
      <Dialog.Description>{$t('skills.roles.members.description')}</Dialog.Description>
    </Dialog.Header>

    <div class="grid gap-4 md:grid-cols-2">
      <section class="min-w-0">
        <h3 class="mb-2 text-sm font-medium">
          {$t('skills.roles.members.current', { count: detail?.employees.length ?? 0 })}
        </h3>
        {#if detail === null}
          <Skeleton class="h-40 w-full" />
        {:else if detail.employees.length === 0}
          <p class="ui:text-muted-foreground rounded-md border border-dashed px-3 py-8 text-center text-sm">
            {$t('skills.roles.members.none')}
          </p>
        {:else}
          <ul class="max-h-80 divide-y overflow-y-auto rounded-md border">
            {#each detail.employees as employee (employee.id)}
              <li class="flex items-center gap-2 px-3 py-2 text-sm">
                <span class="min-w-0 flex-1">
                  <span class="block truncate">{employee.fullname}</span>
                  <span class="ui:text-muted-foreground block truncate text-xs"
                    >{employee.employeeCode}{employee.jobTitle ? ` · ${employee.jobTitle}` : ''}</span
                  >
                </span>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={$t('skills.roles.members.remove', { name: employee.fullname })}
                  onclick={() => change([], [employee.id])}
                >
                  <XIcon size={14} />
                </Button>
              </li>
            {/each}
          </ul>
        {/if}
      </section>

      <section class="min-w-0">
        <h3 class="mb-2 text-sm font-medium">{$t('skills.roles.members.add_title')}</h3>
        <Input bind:value={search} placeholder={$t('skills.roles.members.search')} class="mb-2" />
        {#if searching && candidates.length === 0}
          <Skeleton class="h-40 w-full" />
        {:else if addable.length === 0}
          <p class="ui:text-muted-foreground px-3 py-8 text-center text-sm">{$t(candidates.length > 0 ? 'skills.roles.members.all_assigned' : 'skills.roles.members.no_results')}</p>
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
                <Button variant="outline" size="sm" onclick={() => change([candidate.id], [])}>
                  {$t('skills.roles.members.add')}
                </Button>
              </li>
            {/each}
          </ul>
          <Button
            variant="ghost"
            size="sm"
            class="mt-2"
            loading={skillsApi.isSaving}
            onclick={() => change(addable.map((candidate) => candidate.id), [])}
          >
            {$t('skills.roles.members.add_all', { count: addable.length })}
          </Button>
        {/if}
      </section>
    </div>
  </Dialog.Content>
</Dialog.Root>
