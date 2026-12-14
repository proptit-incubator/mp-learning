<script lang="ts">
  import * as Table from '@cio/ui/base/table';
  import { Badge } from '@cio/ui/base/badge';
  import { Button } from '@cio/ui/base/button';
  import { Progress } from '@cio/ui/base/progress';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import { Empty } from '@cio/ui/custom/empty';
  import UsersRoundIcon from '@lucide/svelte/icons/users-round';

  import { t } from '$lib/utils/functions/translations';
  import { formatDueDay } from '../utils/onboarding-path-utils';
  import type { OnboardingPathMember } from '../utils/types';
  import PathMembersDialog from './path-members-dialog.svelte';

  interface Props {
    pathId: string;
    pathTitle: string;
    isActive: boolean;
    canAssign: boolean;
    members: OnboardingPathMember[] | null;
    onchange: () => Promise<void>;
  }

  let { pathId, pathTitle, isActive, canAssign, members, onchange }: Props = $props();

  let dialogOpen = $state(false);

  const readyCount = $derived(members?.filter((member) => member.progress.isReady).length ?? 0);
  const overdueCount = $derived(members?.filter((member) => member.isOverdue).length ?? 0);
</script>

<div class="space-y-4">
  <div class="flex flex-wrap items-center justify-between gap-3">
    <div class="ui:text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-sm">
      <span>{$t('onboarding_paths.members.summary_total', { count: members?.length ?? 0 })}</span>
      <span>{$t('onboarding_paths.members.summary_ready', { count: readyCount })}</span>
      {#if overdueCount}
        <span class="ui:text-danger-foreground"
          >{$t('onboarding_paths.members.summary_overdue', { count: overdueCount })}</span
        >
      {/if}
    </div>
    {#if canAssign}
      <Button onclick={() => (dialogOpen = true)} testId="onboarding-path-assign">
        {$t('onboarding_paths.members.assign')}
      </Button>
    {/if}
  </div>

  {#if canAssign && !isActive}
    <p class="ui:bg-warning-soft ui:text-warning-foreground rounded-md px-3 py-2 text-sm">
      {$t('onboarding_paths.members.inactive_hint')}
    </p>
  {/if}

  {#if members === null}
    <Skeleton class="h-48 w-full rounded-md" />
  {:else if members.length === 0}
    <Empty
      title={$t('onboarding_paths.members.empty_title')}
      description={$t('onboarding_paths.members.empty_description')}
      icon={UsersRoundIcon}
      variant="page"
    >
      {#if canAssign}
        <Button onclick={() => (dialogOpen = true)}>{$t('onboarding_paths.members.assign')}</Button>
      {/if}
    </Empty>
  {:else}
    <div class="overflow-x-auto rounded-md border">
      <Table.Root>
        <Table.Header>
          <Table.Row>
            <Table.Head>{$t('onboarding_paths.members.table.name')}</Table.Head>
            <Table.Head>{$t('onboarding_paths.members.table.department')}</Table.Head>
            <Table.Head>{$t('onboarding_paths.members.table.due_date')}</Table.Head>
            <Table.Head class="min-w-48">{$t('onboarding_paths.members.table.progress')}</Table.Head>
            <Table.Head>{$t('onboarding_paths.members.table.status')}</Table.Head>
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {#each members as member (member.employeeId)}
            <Table.Row>
              <Table.Cell>
                <span class="block font-medium">{member.fullname}</span>
                <span class="ui:text-muted-foreground block text-xs">
                  {member.employeeCode}{member.jobTitle ? ` · ${member.jobTitle}` : ''}
                </span>
              </Table.Cell>
              <Table.Cell>{member.department || '—'}</Table.Cell>
              <Table.Cell>{member.dueDate ? formatDueDay(member.dueDate) : '—'}</Table.Cell>
              <Table.Cell>
                <div class="flex items-center gap-2">
                  <Progress value={member.progress.percent} class="h-1.5 flex-1" />
                  <span class="w-24 shrink-0 text-xs tabular-nums">
                    {$t('onboarding_paths.progress.done_of', {
                      done: member.progress.doneCount,
                      total: member.progress.requiredCount
                    })}
                  </span>
                </div>
              </Table.Cell>
              <Table.Cell>
                <span class="flex flex-wrap gap-1">
                  {#if member.progress.isReady}
                    <Badge variant="success">{$t('onboarding_paths.progress.completed')}</Badge>
                  {:else if member.progress.doneCount > 0}
                    <Badge variant="secondary">{$t('onboarding_paths.report.state.IN_PROGRESS')}</Badge>
                  {:else}
                    <Badge variant="outline">{$t('onboarding_paths.report.state.NOT_STARTED')}</Badge>
                  {/if}
                  {#if member.source === 'SELF'}
                    <Badge variant="outline">{$t('onboarding_paths.members.self_joined')}</Badge>
                  {/if}
                  {#if member.isOverdue}
                    <Badge variant="destructive">{$t('onboarding_paths.progress.overdue')}</Badge>
                  {/if}
                </span>
              </Table.Cell>
            </Table.Row>
          {/each}
        </Table.Body>
      </Table.Root>
    </div>
  {/if}
</div>

{#if canAssign}
  <PathMembersDialog bind:open={dialogOpen} {pathId} {pathTitle} {members} {onchange} />
{/if}
