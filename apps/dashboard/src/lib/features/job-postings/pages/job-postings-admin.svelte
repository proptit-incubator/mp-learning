<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import * as DropdownMenu from '@cio/ui/base/dropdown-menu';
  import * as Page from '@cio/ui/base/page';
  import * as Table from '@cio/ui/base/table';
  import { Button } from '@cio/ui/base/button';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import { Empty } from '@cio/ui/custom/empty';
  import { IconButton } from '@cio/ui/custom/icon-button';
  import BriefcaseBusinessIcon from '@lucide/svelte/icons/briefcase-business';
  import EllipsisVerticalIcon from '@lucide/svelte/icons/ellipsis-vertical';

  import { DeleteModal } from '$features/ui';
  import { currentOrg } from '$lib/utils/store/org';
  import { t } from '$lib/utils/functions/translations';
  import { skillsApi } from '$features/skills/api/skills.svelte';
  import JobRoleImage from '$features/skills/components/job-role-image.svelte';
  import { jobPostingsApi } from '../api/job-postings.svelte';
  import JobPostingDialog from '../components/job-posting-dialog.svelte';
  import StatusPill from '../components/status-pill.svelte';
  import { PHASE_TONE_CLASS, formatClosingDate } from '../utils/job-posting-utils';
  import type { ManagedJobPosting } from '../utils/types';

  let dialogOpen = $state(false);
  let dialogKey = $state(0);
  let editing = $state<ManagedJobPosting | null>(null);
  let deleting = $state<ManagedJobPosting | null>(null);
  let deleteOpen = $state(false);
  let loadedOrgId = '';

  const postings = $derived(jobPostingsApi.managedPostings);
  const roles = $derived(skillsApi.roles ?? []);

  $effect(() => {
    const organizationId = $currentOrg.id;
    if (!organizationId || organizationId === loadedOrgId) return;

    loadedOrgId = organizationId;
    void jobPostingsApi.listManaged();
    void skillsApi.listRoles();
  });

  function openForm(posting: ManagedJobPosting | null) {
    jobPostingsApi.resetErrors();
    editing = posting;
    dialogKey += 1;
    dialogOpen = true;
  }

  function askDelete(posting: ManagedJobPosting) {
    deleting = posting;
    deleteOpen = true;
  }

  async function confirmDelete() {
    if (!deleting) return;

    const deleted = await jobPostingsApi.deletePosting(deleting.id);
    if (!deleted) return;

    deleteOpen = false;
    deleting = null;
  }
</script>

<svelte:head>
  <title>{$t('job_postings.admin.title')}</title>
</svelte:head>

<Page.Root class="w-full">
  <Page.Header>
    <Page.HeaderContent>
      <Page.Title>{$t('job_postings.admin.title')}</Page.Title>
      <Page.Subtitle>{$t('job_postings.admin.subtitle')}</Page.Subtitle>
    </Page.HeaderContent>
    <Page.Action>
      <Button onclick={() => openForm(null)} testId="job-posting-create">{$t('job_postings.admin.add')}</Button>
    </Page.Action>
  </Page.Header>

  <Page.Body>
    {#snippet child()}
      {#if postings === null}
        <Skeleton class="h-48 w-full rounded-md" />
      {:else if postings.length === 0}
        <Empty
          title={$t('job_postings.admin.empty_title')}
          description={$t('job_postings.admin.empty_description')}
          icon={BriefcaseBusinessIcon}
          variant="page"
        >
          <Button onclick={() => openForm(null)}>{$t('job_postings.admin.add')}</Button>
        </Empty>
      {:else}
        <div class="ui:bg-card rounded-xl border">
          <Table.Root>
            <Table.Header>
              <Table.Row>
                <Table.Head>{$t('job_postings.admin.table.posting')}</Table.Head>
                <Table.Head>{$t('job_postings.admin.table.status')}</Table.Head>
                <Table.Head class="text-right">{$t('job_postings.admin.table.openings')}</Table.Head>
                <Table.Head>{$t('job_postings.admin.table.closes')}</Table.Head>
                <Table.Head class="text-right">{$t('job_postings.admin.table.applications')}</Table.Head>
                <Table.Head class="text-right">{$t('job_postings.admin.table.actions')}</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {#each postings as posting (posting.id)}
                <Table.Row data-testid="job-posting-row">
                  <Table.Cell>
                    <a href={resolve(`/jobs/${posting.id}`, {})} class="flex min-w-0 items-center gap-3">
                      <JobRoleImage imageUrl={posting.roleImageUrl} size={36} />
                      <span class="min-w-0">
                        <span class="block truncate font-medium">{posting.title}</span>
                        <span class="ui:text-muted-foreground block truncate text-xs">
                          {[posting.roleName, posting.department, posting.location].filter(Boolean).join(' · ')}
                        </span>
                      </span>
                    </a>
                  </Table.Cell>
                  <Table.Cell>
                    <StatusPill
                      label={$t(`job_postings.phase.${posting.phase}`)}
                      toneClass={PHASE_TONE_CLASS[posting.phase]}
                    />
                  </Table.Cell>
                  <Table.Cell class="text-right tabular-nums">{posting.openings}</Table.Cell>
                  <Table.Cell class="whitespace-nowrap">
                    {posting.closesAt ? formatClosingDate(posting.closesAt) : $t('job_postings.no_deadline')}
                  </Table.Cell>
                  <Table.Cell class="text-right tabular-nums">
                    <a href={resolve(`/jobs/${posting.id}`, {})} class="ui:hover:underline">
                      {posting.applicationCount}
                      {#if posting.pendingApplicationCount}
                        <span class="text-xs text-amber-600">
                          ({$t('job_postings.admin.pending', { count: posting.pendingApplicationCount })})
                        </span>
                      {/if}
                    </a>
                  </Table.Cell>
                  <Table.Cell class="text-right">
                    <DropdownMenu.Root>
                      <DropdownMenu.Trigger>
                        {#snippet child({ props })}
                          <IconButton {...props} size="icon-sm" aria-label={$t('job_postings.admin.table.actions')}>
                            <EllipsisVerticalIcon class="size-4" />
                          </IconButton>
                        {/snippet}
                      </DropdownMenu.Trigger>
                      <DropdownMenu.Content align="end">
                        <DropdownMenu.Item onclick={() => goto(resolve(`/jobs/${posting.id}`, {}))}>
                          {$t('job_postings.admin.actions.applications')}
                        </DropdownMenu.Item>
                        <DropdownMenu.Item onclick={() => openForm(posting)}>
                          {$t('job_postings.admin.actions.edit')}
                        </DropdownMenu.Item>
                        {#if posting.status === 'OPEN'}
                          <DropdownMenu.Item onclick={() => jobPostingsApi.setStatus(posting.id, 'CLOSED')}>
                            {$t('job_postings.admin.actions.close')}
                          </DropdownMenu.Item>
                        {:else}
                          <DropdownMenu.Item onclick={() => jobPostingsApi.setStatus(posting.id, 'OPEN')}>
                            {$t('job_postings.admin.actions.open')}
                          </DropdownMenu.Item>
                        {/if}
                        <DropdownMenu.Separator />
                        <DropdownMenu.Item variant="destructive" onclick={() => askDelete(posting)}>
                          {$t('job_postings.admin.actions.delete')}
                        </DropdownMenu.Item>
                      </DropdownMenu.Content>
                    </DropdownMenu.Root>
                  </Table.Cell>
                </Table.Row>
              {/each}
            </Table.Body>
          </Table.Root>
        </div>
      {/if}
    {/snippet}
  </Page.Body>
</Page.Root>

{#key dialogKey}
  <JobPostingDialog bind:open={dialogOpen} posting={editing} {roles} />
{/key}

<DeleteModal bind:open={deleteOpen} isLoading={jobPostingsApi.isSaving} onDelete={confirmDelete} />
