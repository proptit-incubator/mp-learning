<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import * as Page from '@cio/ui/base/page';
  import * as UnderlineTabs from '@cio/ui/custom/underline-tabs';
  import { Badge } from '@cio/ui/base/badge';
  import { Button } from '@cio/ui/base/button';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import { Empty } from '@cio/ui/custom/empty';
  import ChevronLeftIcon from '@lucide/svelte/icons/chevron-left';
  import RouteIcon from '@lucide/svelte/icons/route';

  import { DeleteModal } from '$features/ui';
  import { skillsApi } from '$features/skills/api/skills.svelte';
  import { currentOrg } from '$lib/utils/store/org';
  import { t } from '$lib/utils/functions/translations';
  import { onboardingPathsApi } from '../api/onboarding-paths.svelte';
  import { toStageDrafts, toStructurePayload } from '../utils/onboarding-path-utils';
  import type {
    OnboardingPathDetail,
    OnboardingPathMember,
    OnboardingPathMetaDraft,
    OnboardingPathStatus,
    OnboardingStageDraft
  } from '../utils/types';
  import PathMembersPanel from '../components/path-members-panel.svelte';
  import PathMetaFields from '../components/path-meta-fields.svelte';
  import PathReport from '../components/path-report.svelte';
  import PathStatusBadge from '../components/path-status-badge.svelte';
  import PathStatusControl from '../components/path-status-control.svelte';
  import StageEditor from '../components/stage-editor.svelte';

  interface Props {
    pathId: string;
  }

  let { pathId }: Props = $props();

  let detail = $state<OnboardingPathDetail | null>(null);
  let loaded = $state(false);
  let members = $state<OnboardingPathMember[] | null>(null);
  let meta = $state<OnboardingPathMetaDraft>({
    title: '',
    description: '',
    jobRoleId: null,
    targetDays: null,
    status: 'DRAFT',
    isOpen: false
  });
  let stages = $state<OnboardingStageDraft[]>([]);
  let savedSnapshot = $state('');
  const WORKSPACE_TABS = ['structure', 'people', 'report'];
  const requestedTab = page.url.searchParams.get('tab') ?? '';
  let activeTab = $state(WORKSPACE_TABS.includes(requestedTab) ? requestedTab : 'structure');
  let deleteOpen = $state(false);
  let triedSave = $state(false);
  let loadedKey = '';

  const canManage = $derived(Boolean(detail?.permissions.canManage));
  const canAssign = $derived(Boolean(detail?.permissions.canAssign));
  const currentSnapshot = $derived(JSON.stringify({ meta, structure: toStructurePayload(stages) }));
  const isDirty = $derived(loaded && currentSnapshot !== savedSnapshot);
  const titleMissing = $derived(meta.title.trim() === '');

  $effect(() => {
    const organizationId = $currentOrg.id;
    const key = `${organizationId}:${pathId}`;
    if (!organizationId || key === loadedKey) return;

    loadedKey = key;
    void load();
  });

  function applyDetail(next: OnboardingPathDetail) {
    detail = next;
    meta = {
      title: next.title,
      description: next.description,
      jobRoleId: next.jobRoleId,
      targetDays: next.targetDays,
      status: next.status as OnboardingPathStatus,
      isOpen: next.isOpen
    };
    stages = toStageDrafts(next.stages);
    savedSnapshot = JSON.stringify({ meta, structure: toStructurePayload(stages) });
  }

  async function loadMembers() {
    members = await onboardingPathsApi.listMembers(pathId);
  }

  async function load() {
    const [next] = await Promise.all([
      onboardingPathsApi.getPath(pathId),
      skillsApi.listRoles(),
      skillsApi.listSkills()
    ]);
    if (next) {
      applyDetail(next);
      void loadMembers();
    }
    loaded = true;
  }

  async function save() {
    triedSave = true;
    if (titleMissing) return;

    const saved = await onboardingPathsApi.savePath(pathId, meta, toStructurePayload(stages));
    if (!saved) return;

    applyDetail(saved);
    triedSave = false;
    await loadMembers();
  }

  async function confirmDelete() {
    const deleted = await onboardingPathsApi.deletePath(pathId);
    if (!deleted) return;

    deleteOpen = false;
    await goto('/onboarding-paths');
  }
</script>

<svelte:head>
  <title>{detail?.title ?? $t('onboarding_paths.admin.title')} · MP Learning</title>
</svelte:head>

<Page.Root class="w-full">
  <Page.Header>
    <Page.HeaderContent>
      <a
        href="/onboarding-paths"
        class="ui:text-muted-foreground ui:hover:text-foreground mb-1 inline-flex items-center gap-1 text-sm"
      >
        <ChevronLeftIcon size={14} />
        {$t('onboarding_paths.admin.back')}
      </a>
      <Page.Title>
        <span class="inline-flex flex-wrap items-center gap-2">
          {detail?.title ?? $t('onboarding_paths.admin.title')}
          {#if detail}
            <PathStatusBadge status={detail.status as OnboardingPathStatus} size="md" />
            {#if detail.isOpen}
              <Badge variant="secondary">{$t('onboarding_paths.admin.open_badge')}</Badge>
            {/if}
          {/if}
        </span>
      </Page.Title>
      {#if detail?.jobRoleName}
        <Page.Subtitle>{$t('onboarding_paths.admin.for_role', { role: detail.jobRoleName })}</Page.Subtitle>
      {/if}
    </Page.HeaderContent>
    {#if canManage && activeTab === 'structure'}
      <Page.Action>
        <Button variant="outline" onclick={() => (deleteOpen = true)}>{$t('onboarding_paths.actions.delete')}</Button>
        <Button onclick={save} loading={onboardingPathsApi.isSaving} disabled={!isDirty} testId="onboarding-path-save">
          {$t('onboarding_paths.actions.save')}
        </Button>
      </Page.Action>
    {/if}
  </Page.Header>

  <Page.Body>
    {#snippet child()}
      {#if !loaded}
        <Skeleton class="h-96 w-full rounded-2xl" />
      {:else if !detail}
        <Empty
          title={$t('onboarding_paths.admin.not_found_title')}
          description={$t('onboarding_paths.admin.not_found_description')}
          icon={RouteIcon}
          variant="page"
        >
          <Button variant="outline" href="/onboarding-paths">{$t('onboarding_paths.admin.back')}</Button>
        </Empty>
      {:else}
        <UnderlineTabs.Root bind:value={activeTab} class="min-w-0">
          <UnderlineTabs.List>
            <UnderlineTabs.Trigger value="structure">{$t('onboarding_paths.tabs.structure')}</UnderlineTabs.Trigger>
            <UnderlineTabs.Trigger value="people">
              {$t('onboarding_paths.tabs.people')}
              {#if members?.length}
                <span class="ui:text-muted-foreground ml-1 text-xs tabular-nums">{members.length}</span>
              {/if}
            </UnderlineTabs.Trigger>
            <UnderlineTabs.Trigger value="report" data-testid="onboarding-path-report-tab">
              {$t('onboarding_paths.tabs.report')}
            </UnderlineTabs.Trigger>
          </UnderlineTabs.List>

          <UnderlineTabs.Content value="structure" class="mt-4">
            <div class="grid gap-6 xl:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
              <div class="h-fit space-y-4">
                <PathStatusControl
                  bind:status={meta.status}
                  savedStatus={detail.status as OnboardingPathStatus}
                  disabled={!canManage}
                />
                <section class="ui:bg-card rounded-2xl border p-5">
                  <h2 class="mb-4 text-sm font-semibold">{$t('onboarding_paths.structure.details')}</h2>
                  <PathMetaFields
                    bind:draft={meta}
                    roles={skillsApi.roles ?? []}
                    titleError={triedSave && titleMissing}
                    disabled={!canManage}
                  />
                </section>
              </div>

              <section class="min-w-0">
                <div class="mb-3">
                  <h2 class="text-sm font-semibold">{$t('onboarding_paths.structure.stages')}</h2>
                  <p class="ui:text-muted-foreground text-xs">{$t('onboarding_paths.structure.stages_hint')}</p>
                </div>
                <StageEditor bind:stages skills={skillsApi.skills ?? []} disabled={!canManage} />
              </section>
            </div>
          </UnderlineTabs.Content>

          <UnderlineTabs.Content value="people" class="mt-4">
            <PathMembersPanel
              {pathId}
              pathTitle={detail.title}
              isActive={detail.status === 'ACTIVE'}
              {canAssign}
              {members}
              onchange={loadMembers}
            />
          </UnderlineTabs.Content>

          <UnderlineTabs.Content value="report" class="mt-4">
            {#if activeTab === 'report'}
              <PathReport {pathId} />
            {/if}
          </UnderlineTabs.Content>
        </UnderlineTabs.Root>
      {/if}
    {/snippet}
  </Page.Body>
</Page.Root>

<DeleteModal bind:open={deleteOpen} isLoading={onboardingPathsApi.isSaving} onDelete={confirmDelete} />
