<script lang="ts">
  import * as Page from '@cio/ui/base/page';
  import { Badge } from '@cio/ui/base/badge';
  import { Button } from '@cio/ui/base/button';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import { Empty } from '@cio/ui/custom/empty';
  import BookOpenIcon from '@lucide/svelte/icons/book-open';
  import BriefcaseIcon from '@lucide/svelte/icons/briefcase';
  import CalendarClockIcon from '@lucide/svelte/icons/calendar-clock';
  import LayersIcon from '@lucide/svelte/icons/layers';
  import RouteIcon from '@lucide/svelte/icons/route';
  import TargetIcon from '@lucide/svelte/icons/target';
  import UsersRoundIcon from '@lucide/svelte/icons/users-round';

  import { employeesApi } from '$features/employees/api/employees.svelte';
  import { skillsApi } from '$features/skills/api/skills.svelte';
  import { currentOrg } from '$lib/utils/store/org';
  import { t } from '$lib/utils/functions/translations';
  import { onboardingPathsApi } from '../api/onboarding-paths.svelte';
  import { PATH_STATUS_VARIANT } from '../utils/onboarding-path-utils';
  import type { OnboardingPathStatus } from '../utils/types';
  import PathCreateDialog from '../components/path-create-dialog.svelte';

  let createOpen = $state(false);
  let loadedOrgId = '';

  const canManage = $derived(Boolean(employeesApi.access?.canManageCourses));

  $effect(() => {
    const organizationId = $currentOrg.id;
    if (!organizationId || organizationId === loadedOrgId) return;

    loadedOrgId = organizationId;
    void employeesApi.loadAccess(organizationId);
    void onboardingPathsApi.listPaths();
    void skillsApi.listRoles();
  });
</script>

<svelte:head>
  <title>{$t('onboarding_paths.admin.title')} · MP Learning</title>
</svelte:head>

<Page.Root class="w-full">
  <Page.Header>
    <Page.HeaderContent>
      <Page.Title>{$t('onboarding_paths.admin.title')}</Page.Title>
      <Page.Subtitle>{$t('onboarding_paths.admin.subtitle')}</Page.Subtitle>
    </Page.HeaderContent>
    {#if canManage}
      <Page.Action>
        <Button onclick={() => (createOpen = true)} testId="onboarding-path-create">
          {$t('onboarding_paths.admin.create')}
        </Button>
      </Page.Action>
    {/if}
  </Page.Header>

  <Page.Body>
    {#snippet child()}
      {#if onboardingPathsApi.paths === null}
        <div class="grid gap-4 lg:grid-cols-2">
          <Skeleton class="h-44 w-full rounded-2xl" />
          <Skeleton class="h-44 w-full rounded-2xl" />
        </div>
      {:else if onboardingPathsApi.paths.length === 0}
        <Empty
          title={$t('onboarding_paths.admin.empty_title')}
          description={$t('onboarding_paths.admin.empty_description')}
          icon={RouteIcon}
          variant="page"
        >
          {#if canManage}
            <Button onclick={() => (createOpen = true)}>{$t('onboarding_paths.admin.create')}</Button>
          {/if}
        </Empty>
      {:else}
        <div class="grid gap-4 lg:grid-cols-2">
          {#each onboardingPathsApi.paths as path (path.id)}
            <a
              href={`/onboarding-paths/${path.id}`}
              class="ui:bg-card ui:hover:border-primary/40 flex flex-col rounded-2xl border p-5 transition-colors"
              data-testid="onboarding-path-card"
            >
              <div class="flex items-start justify-between gap-3">
                <div class="min-w-0">
                  <h3 class="truncate text-base font-semibold">{path.title}</h3>
                  <p class="ui:text-muted-foreground mt-1 inline-flex items-center gap-1.5 text-sm">
                    <BriefcaseIcon size={14} />
                    {path.jobRoleName ?? $t('onboarding_paths.admin.no_job_role')}
                  </p>
                </div>
                <Badge variant={PATH_STATUS_VARIANT[path.status as OnboardingPathStatus]}>
                  {$t(`onboarding_paths.status.${path.status}`)}
                </Badge>
              </div>
              <div class="mt-2 flex flex-wrap gap-1">
                <Badge variant="outline">{$t(`onboarding_paths.kinds.${path.kind}`)}</Badge>
                {#if path.isOpen}
                  <Badge variant="secondary">{$t('onboarding_paths.admin.open_badge')}</Badge>
                {/if}
              </div>
              {#if path.description}
                <p class="ui:text-muted-foreground mt-2 line-clamp-2 text-sm">{path.description}</p>
              {/if}
              <div class="flex-1"></div>
              <dl class="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 border-t pt-4 text-sm sm:grid-cols-4">
                <div class="flex items-center gap-1.5">
                  <LayersIcon size={14} class="ui:text-muted-foreground custom" />
                  <dt class="sr-only">{$t('onboarding_paths.admin.stages')}</dt>
                  <dd>{$t('onboarding_paths.admin.stage_count', { count: path.stageCount })}</dd>
                </div>
                <div class="flex items-center gap-1.5">
                  <BookOpenIcon size={14} class="ui:text-muted-foreground custom" />
                  <dt class="sr-only">{$t('onboarding_paths.admin.courses')}</dt>
                  <dd>{$t('onboarding_paths.admin.course_count', { count: path.courseCount })}</dd>
                </div>
                <div class="flex items-center gap-1.5">
                  <TargetIcon size={14} class="ui:text-muted-foreground custom" />
                  <dt class="sr-only">{$t('onboarding_paths.admin.skills')}</dt>
                  <dd>{$t('onboarding_paths.admin.skill_count', { count: path.skillCount })}</dd>
                </div>
                <div class="flex items-center gap-1.5">
                  <UsersRoundIcon size={14} class="ui:text-muted-foreground custom" />
                  <dt class="sr-only">{$t('onboarding_paths.admin.members')}</dt>
                  <dd>{$t('onboarding_paths.admin.member_count', { count: path.memberCount })}</dd>
                </div>
              </dl>
              {#if path.targetDays}
                <p class="ui:text-muted-foreground mt-3 inline-flex items-center gap-1.5 text-xs">
                  <CalendarClockIcon size={13} />
                  {$t('onboarding_paths.admin.target_days', { days: path.targetDays })}
                </p>
              {/if}
            </a>
          {/each}
        </div>
      {/if}
    {/snippet}
  </Page.Body>
</Page.Root>

{#if canManage}
  <PathCreateDialog bind:open={createOpen} roles={skillsApi.roles ?? []} />
{/if}
