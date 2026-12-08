<script lang="ts">
  import { goto } from '$app/navigation';
  import * as Dialog from '@cio/ui/base/dialog';
  import * as Page from '@cio/ui/base/page';
  import { Badge } from '@cio/ui/base/badge';
  import { Button } from '@cio/ui/base/button';
  import { Progress } from '@cio/ui/base/progress';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import { Empty } from '@cio/ui/custom/empty';
  import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
  import BriefcaseIcon from '@lucide/svelte/icons/briefcase';
  import CalendarClockIcon from '@lucide/svelte/icons/calendar-clock';
  import ChevronLeftIcon from '@lucide/svelte/icons/chevron-left';
  import CircleCheckBigIcon from '@lucide/svelte/icons/circle-check-big';
  import FlagTriangleRightIcon from '@lucide/svelte/icons/flag-triangle-right';
  import RouteIcon from '@lucide/svelte/icons/route';

  import { currentOrg } from '$lib/utils/store/org';
  import { t } from '$lib/utils/functions/translations';
  import { onboardingPathsApi } from '../api/onboarding-paths.svelte';
  import {
    formatDueDay,
    learnerItemHref,
    readyLabelKey,
    stageDisplayTitle,
    stageKindKey,
    STAGE_STATUS_VARIANT
  } from '../utils/onboarding-path-utils';
  import type { MyOnboardingPath, OnboardingStageStatus } from '../utils/types';
  import MyPathItem from '../components/my-path-item.svelte';

  interface Props {
    pathId: string;
  }

  let { pathId }: Props = $props();

  const STAGE_MARKER: Record<OnboardingStageStatus, string> = {
    DONE: 'border-emerald-500 bg-emerald-500 text-white',
    IN_PROGRESS: 'ui:border-primary ui:text-primary ui:bg-background',
    NOT_STARTED: 'ui:border-muted-foreground/40 ui:text-muted-foreground ui:bg-background'
  };

  let path = $state<MyOnboardingPath | null>(null);
  let loaded = $state(false);
  let leaveOpen = $state(false);
  let loadedKey = '';

  const nextItem = $derived(
    path?.nextItemId ? path.stages.flatMap((stage) => stage.items).find((item) => item.id === path?.nextItemId) : null
  );
  const nextHref = $derived(nextItem ? learnerItemHref(nextItem) : null);

  $effect(() => {
    const organizationId = $currentOrg.id;
    const key = `${organizationId}:${pathId}`;
    if (!organizationId || key === loadedKey) return;

    loadedKey = key;
    void load();
  });

  async function load() {
    path = await onboardingPathsApi.getMine(pathId);
    loaded = true;
  }

  async function handleLeave() {
    const left = await onboardingPathsApi.leavePath(pathId);
    if (!left) return;

    leaveOpen = false;
    await goto('/lms/onboarding-paths');
  }
</script>

<svelte:head>
  <title>{path?.title ?? $t('onboarding_paths.learner.title')} · MP Learning</title>
</svelte:head>

<Page.Root class="w-full">
  <Page.Header>
    <Page.HeaderContent>
      <a
        href="/lms/onboarding-paths"
        class="ui:text-muted-foreground ui:hover:text-foreground mb-1 inline-flex items-center gap-1 text-sm"
      >
        <ChevronLeftIcon size={14} />
        {$t('onboarding_paths.learner.back')}
      </a>
      <Page.Title>{path?.title ?? $t('onboarding_paths.learner.title')}</Page.Title>
      {#if path?.description}
        <Page.Subtitle>{path.description}</Page.Subtitle>
      {/if}
    </Page.HeaderContent>
    {#if path?.source === 'SELF'}
      <Page.Action>
        <Button variant="outline" onclick={() => (leaveOpen = true)} data-testid="onboarding-path-leave">
          {$t('onboarding_paths.learner.leave')}
        </Button>
      </Page.Action>
    {/if}
  </Page.Header>

  <Page.Body>
    {#snippet child()}
      {#if !loaded}
        <Skeleton class="h-40 w-full rounded-2xl" />
        <Skeleton class="h-72 w-full rounded-2xl" />
      {:else if !path && onboardingPathsApi.myPathLoadFailed}
        <Empty title={$t('mp_workspace.load_error')} icon={RouteIcon} variant="page">
          <Button variant="outline" onclick={load}>{$t('mp_workspace.retry')}</Button>
        </Empty>
      {:else if !path}
        <Empty
          title={$t('onboarding_paths.learner.not_found_title')}
          description={$t('onboarding_paths.learner.not_found_description')}
          icon={RouteIcon}
          variant="page"
        >
          <Button variant="outline" href="/lms/onboarding-paths">{$t('onboarding_paths.learner.back')}</Button>
        </Empty>
      {:else}
        <section class="ui:bg-card rounded-2xl border p-5 sm:p-6">
          <div class="flex flex-wrap items-start justify-between gap-4">
            <div class="min-w-0 space-y-2">
              <div class="ui:text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-sm">
                {#if path.jobRoleName}
                  <span class="inline-flex items-center gap-1.5">
                    <BriefcaseIcon size={14} />{$t('onboarding_paths.learner.for_role', { role: path.jobRoleName })}
                  </span>
                {/if}
                {#if path.dueDate}
                  <span class="inline-flex items-center gap-1.5 {path.isOverdue ? 'ui:text-danger-foreground' : ''}">
                    <CalendarClockIcon size={14} />
                    {$t('onboarding_paths.learner.due', { date: formatDueDay(path.dueDate) })}
                  </span>
                {/if}
              </div>
              <p class="text-3xl font-semibold tabular-nums">{path.progress.percent}%</p>
              <p class="ui:text-muted-foreground text-sm">
                {$t('onboarding_paths.progress.done_of', {
                  done: path.progress.doneCount,
                  total: path.progress.requiredCount
                })}
              </p>
            </div>
            {#if path.progress.isReady}
              <Badge variant="success" class="px-3 py-1 text-sm">
                <CircleCheckBigIcon />
                {$t(readyLabelKey(path.kind))}
              </Badge>
            {:else if path.isOverdue}
              <Badge variant="destructive">{$t('onboarding_paths.progress.overdue')}</Badge>
            {/if}
          </div>
          <Progress value={path.progress.percent} class="mt-4 h-2" />
        </section>

        {#if nextItem}
          <section
            class="ui:border-primary/30 ui:bg-primary/5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4"
          >
            <div class="flex min-w-0 items-center gap-3">
              <FlagTriangleRightIcon size={20} class="ui:text-primary custom shrink-0" />
              <div class="min-w-0">
                <p class="ui:text-primary text-xs font-semibold">{$t('onboarding_paths.learner.next_title')}</p>
                <p class="truncate font-medium">{nextItem.course?.title ?? nextItem.skill?.name}</p>
              </div>
            </div>
            {#if nextHref}
              <Button href={nextHref}>
                {$t(
                  nextItem.course
                    ? 'onboarding_paths.learner.next_course_cta'
                    : 'onboarding_paths.learner.next_skill_cta'
                )}
                <ArrowRightIcon size={14} />
              </Button>
            {/if}
          </section>
        {/if}

        {#if path.stages.length === 0}
          <Empty
            title={$t('onboarding_paths.learner.no_items_title')}
            description={$t('onboarding_paths.learner.no_items_description')}
            icon={RouteIcon}
          />
        {:else}
          <ol class="relative space-y-6">
            {#each path.stages as stage, stageIndex (stage.id)}
              {@const status = stage.status as OnboardingStageStatus}
              {@const courses = stage.items.filter((item) => item.course)}
              {@const stageSkills = stage.items.filter((item) => item.skill)}
              <li class="relative flex gap-4">
                {#if stageIndex < path.stages.length - 1}
                  <span class="ui:bg-border absolute top-9 bottom-[-1.5rem] left-4 w-px" aria-hidden="true"></span>
                {/if}
                <span
                  class="relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full border-2 text-sm font-semibold {STAGE_MARKER[
                    status
                  ]}"
                >
                  {#if status === 'DONE'}
                    <CircleCheckBigIcon size={16} />
                  {:else}
                    {stageIndex + 1}
                  {/if}
                </span>
                <div class="ui:bg-card min-w-0 flex-1 rounded-2xl border p-4">
                  <div class="flex flex-wrap items-start justify-between gap-2">
                    <div class="min-w-0">
                      {#if stage.title.trim()}
                        <p class="ui:text-primary text-xs font-medium">{$t(stageKindKey(stage.kind))}</p>
                      {/if}
                      <h2 class="font-semibold">{stageDisplayTitle(stage, $t)}</h2>
                      {#if stage.description}
                        <p class="ui:text-muted-foreground mt-0.5 text-sm">{stage.description}</p>
                      {/if}
                    </div>
                    <span class="flex items-center gap-2">
                      {#if stage.progress.requiredCount}
                        <span class="ui:text-muted-foreground text-xs tabular-nums">
                          {stage.progress.doneCount}/{stage.progress.requiredCount}
                        </span>
                      {/if}
                      <Badge variant={STAGE_STATUS_VARIANT[status]}>
                        {$t(`onboarding_paths.stage_status.${status}`)}
                      </Badge>
                    </span>
                  </div>
                  <div class="@container mt-4 space-y-5">
                    {#if courses.length}
                      <section class="space-y-1">
                        <h3 class="flex items-baseline gap-2 px-3 text-sm font-medium">
                          {$t('onboarding_paths.learner.courses_heading')}
                          <span class="ui:text-muted-foreground text-xs font-normal tabular-nums">
                            {courses.filter((item) => item.isDone).length}/{courses.length}
                          </span>
                        </h3>
                        <ul class="space-y-1">
                          {#each courses as item (item.id)}
                            <li><MyPathItem {item} isNext={item.id === path.nextItemId} /></li>
                          {/each}
                        </ul>
                      </section>
                    {/if}
                    {#if stageSkills.length}
                      <section class="space-y-2">
                        <h3 class="flex items-baseline gap-2 px-3 text-sm font-medium">
                          {$t('onboarding_paths.learner.skills_heading')}
                          <span class="ui:text-muted-foreground text-xs font-normal tabular-nums">
                            {stageSkills.filter((item) => item.isDone).length}/{stageSkills.length}
                          </span>
                        </h3>
                        <ul class="grid gap-2 @xl:grid-cols-2">
                          {#each stageSkills as item (item.id)}
                            <li class="min-w-0">
                              <MyPathItem
                                {item}
                                isNext={item.id === path.nextItemId}
                                class={item.id === path.nextItemId ? 'h-full' : 'ui:bg-muted/40 h-full'}
                              />
                            </li>
                          {/each}
                        </ul>
                      </section>
                    {/if}
                  </div>
                </div>
              </li>
            {/each}
          </ol>
        {/if}
      {/if}
    {/snippet}
  </Page.Body>
</Page.Root>

<Dialog.Root bind:open={leaveOpen}>
  <Dialog.Content class="w-[95%] max-w-md!">
    <Dialog.Header>
      <Dialog.Title>{$t('onboarding_paths.learner.leave_title')}</Dialog.Title>
      <Dialog.Description>{$t('onboarding_paths.learner.leave_description')}</Dialog.Description>
    </Dialog.Header>
    <Dialog.Footer>
      <Button variant="outline" onclick={() => (leaveOpen = false)}>{$t('onboarding_paths.actions.cancel')}</Button>
      <Button variant="destructive" loading={onboardingPathsApi.isSaving} onclick={handleLeave}>
        {$t('onboarding_paths.learner.leave')}
      </Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
