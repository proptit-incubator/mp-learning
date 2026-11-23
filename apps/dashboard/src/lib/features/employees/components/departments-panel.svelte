<script lang="ts">
  import * as Table from '@cio/ui/base/table';
  import { Button } from '@cio/ui/base/button';
  import { Input } from '@cio/ui/base/input';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import { Empty } from '@cio/ui/custom/empty';
  import Building2Icon from '@lucide/svelte/icons/building-2';
  import PlusIcon from '@lucide/svelte/icons/plus';
  import Trash2Icon from '@lucide/svelte/icons/trash-2';
  import { t } from '$lib/utils/functions/translations';
  import type { DepartmentsApi } from '../api/departments.svelte';

  interface Props {
    api: DepartmentsApi;
    onChanged?: () => void;
  }

  let { api, onChanged = () => {} }: Props = $props();

  let drafts = $state<Record<string, string>>({});
  let newName = $state('');

  $effect(() => {
    drafts = Object.fromEntries(api.departments.map((department) => [department.id, department.name]));
  });

  async function create() {
    const name = newName.trim();
    if (!name) return;

    if (!(await api.create(name))) return;

    newName = '';
    onChanged();
  }

  async function save(departmentId: string) {
    if (await api.rename(departmentId, drafts[departmentId] ?? '')) onChanged();
  }

  async function remove(departmentId: string) {
    await api.remove(departmentId);
    onChanged();
  }
</script>

<section class="departments-panel" data-testid="departments-panel">
  <div class="departments-heading">
    <div>
      <h2>{$t('employees.departments.title')}</h2>
      <p>{$t('employees.departments.description')}</p>
    </div>
    <span class="departments-count">{$t('employees.departments.count', { count: api.departments.length })}</span>
  </div>

  <form
    class="departments-create"
    onsubmit={(event) => {
      event.preventDefault();
      void create();
    }}
  >
    <Input
      bind:value={newName}
      maxlength={150}
      placeholder={$t('employees.departments.new_placeholder')}
      aria-label={$t('employees.departments.new_placeholder')}
      class="h-9"
      data-testid="departments-new-name"
    />
    <Button type="submit" size="sm" loading={api.isCreating} disabled={!newName.trim()} testId="departments-create"
      ><PlusIcon size={16} />{$t('employees.departments.add')}</Button
    >
  </form>

  {#if api.isLoading && !api.departments.length}
    <div class="space-y-2 px-6 pb-6">
      {#each [0, 1, 2] as index (index)}<Skeleton class="h-10 w-full" />{/each}
    </div>
  {:else if !api.departments.length}
    <Empty icon={Building2Icon} title={$t('employees.departments.empty')} class="md:p-6!" />
  {:else}
    <Table.Root>
      <Table.Header
        ><Table.Row
          ><Table.Head class="pl-6">{$t('employees.department')}</Table.Head><Table.Head class="text-right"
            >{$t('employees.departments.active_employees')}</Table.Head
          ><Table.Head class="w-16 pr-6"></Table.Head></Table.Row
        ></Table.Header
      >
      <Table.Body>
        {#each api.departments as department (department.id)}
          {@const changed = (drafts[department.id] ?? '').trim() !== department.name}
          <Table.Row
            ><Table.Cell class="pl-6"
              ><form
                class="flex max-w-xl items-center gap-2"
                onsubmit={(event) => {
                  event.preventDefault();
                  if (changed) void save(department.id);
                }}
              >
                <Input
                  bind:value={drafts[department.id]}
                  maxlength={150}
                  aria-label={$t('employees.department')}
                  class="h-9"
                />
                {#if changed}<Button
                    type="submit"
                    size="sm"
                    loading={api.savingId === department.id}
                    disabled={!(drafts[department.id] ?? '').trim()}>{$t('employees.departments.save')}</Button
                  >{/if}
              </form></Table.Cell
            ><Table.Cell class="text-right tabular-nums"
              >{department.activeEmployees}<span class="ui:text-muted-foreground text-xs">/{department.employees}</span
              ></Table.Cell
            ><Table.Cell class="w-16 pr-6 text-right"
              >{#if department.employees === 0}<Button
                  variant="secondary"
                  size="icon"
                  aria-label={$t('employees.departments.delete')}
                  disabled={api.savingId === department.id}
                  onclick={() => remove(department.id)}><Trash2Icon size={16} /></Button
                >{/if}</Table.Cell
            ></Table.Row
          >
        {/each}
      </Table.Body>
    </Table.Root>
  {/if}

  <p class="departments-hint">{$t('employees.departments.merge_hint')}</p>
</section>

<style>
  .departments-panel {
    background: var(--card);
    border: 1px solid var(--border);
    border-radius: 16px;
    box-shadow: 0 2px 5px rgb(15 23 42 / 3%);
    overflow: hidden;
  }
  .departments-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 24px 24px 18px;
  }
  .departments-heading h2 {
    font-size: 17px;
    font-weight: 650;
    letter-spacing: -0.02em;
  }
  .departments-heading p {
    color: var(--muted-foreground);
    font-size: 13px;
    margin-top: 5px;
    max-width: 720px;
  }
  .departments-count {
    border: 1px solid var(--border);
    border-radius: 7px;
    padding: 5px 10px;
    font-size: 12px;
    white-space: nowrap;
    color: var(--muted-foreground);
  }
  .departments-create {
    display: flex;
    align-items: center;
    gap: 8px;
    max-width: 560px;
    padding: 0 24px 18px;
  }
  .departments-hint {
    border-top: 1px solid var(--border);
    color: var(--muted-foreground);
    font-size: 12px;
    line-height: 1.6;
    padding: 14px 24px;
  }
  @media (max-width: 640px) {
    .departments-heading,
    .departments-create,
    .departments-hint {
      padding-left: 16px;
      padding-right: 16px;
    }
  }
</style>
