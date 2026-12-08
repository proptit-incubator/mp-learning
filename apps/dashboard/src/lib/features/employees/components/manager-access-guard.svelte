<script lang="ts">
  import type { Snippet } from 'svelte';
  import { Button } from '@cio/ui/base/button';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import { Empty } from '@cio/ui/custom/empty';
  import LockIcon from '@lucide/svelte/icons/lock';
  import { currentOrg } from '$lib/utils/store/org';
  import { t } from '$lib/utils/functions/translations';
  import { employeesApi } from '../api/employees.svelte';
  import type { EmployeeAccess } from '../utils/types';

  interface Props {
    allow: (access: EmployeeAccess) => boolean;
    children: Snippet;
  }

  let { allow, children }: Props = $props();

  let checkedOrgId = $state('');

  $effect(() => {
    const organizationId = $currentOrg.id;
    if (!organizationId) return;

    void employeesApi.loadAccess(organizationId).then(() => {
      checkedOrgId = organizationId;
    });
  });

  const access = $derived(employeesApi.access);
  const checked = $derived(Boolean(checkedOrgId) && checkedOrgId === $currentOrg.id);
</script>

{#if access ? allow(access) : checked}
  {@render children()}
{:else if access || checked}
  <Empty
    title={$t('course.not_permitted.header')}
    description={$t('mp_workspace.manager_only')}
    icon={LockIcon}
    variant="page"
  >
    <Button variant="outline" href="/lms">{$t('mp_workspace.back_to_overview')}</Button>
  </Empty>
{:else}
  <div class="space-y-4 p-4" data-testid="manager-access-checking">
    <Skeleton class="h-24 w-full rounded-2xl" />
    <Skeleton class="h-64 w-full rounded-2xl" />
  </div>
{/if}
