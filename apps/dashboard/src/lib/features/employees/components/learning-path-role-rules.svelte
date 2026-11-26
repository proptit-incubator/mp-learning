<script lang="ts">
  import { onDestroy, tick } from 'svelte';
  import { Badge } from '@cio/ui/base/badge';
  import { Button } from '@cio/ui/base/button';
  import SectionCard from '$features/ui/section-card.svelte';
  import { t } from '$lib/utils/functions/translations';
  import { classroomio, type InferResponseType } from '$lib/utils/services/api';
  import { currentOrg } from '$lib/utils/store/org';
  import { isRolloutBlocked, rolloutSignature } from '../utils/learning-path-rollout';
  import type { LearningPaths } from '../utils/types';
  import LearningPathRolloutPreview from './learning-path-rollout-preview.svelte';

  let {
    paths,
    roles,
    pathsLoading,
    pathsError,
    refreshPaths
  }: {
    paths: LearningPaths;
    roles: { id: string; name: string }[];
    pathsLoading: boolean;
    pathsError: boolean;
    refreshPaths: () => Promise<void>;
  } = $props();
  const endpoint = classroomio['learning-paths'][':pathId']['role-rules'];
  type Rules = Extract<InferResponseType<typeof endpoint.$get>, { success: true }>['data'];

  let pathId = $state('');
  let roleId = $state('');
  let dueDays = $state<number | undefined>(undefined);
  let enabled = $state(true);
  let data = $state<Rules | null>(null);
  let loading = $state(false);
  let saving = $state(false);
  let status = $state<'idle' | 'saved' | 'error' | 'changed'>('idle');
  let sequence = 0;
  let loadedOrgId = $state('');
  const selectedPath = $derived(paths.find((path) => path.id === pathId));
  const selectedRole = $derived(roles.find((role) => role.id === roleId));
  const contentBlocked = $derived(!selectedPath || isRolloutBlocked(selectedPath) || data?.canAssign === false);
  const canSave = $derived(
    Boolean(selectedPath && selectedRole && data && loadedOrgId === $currentOrg.id) &&
      !loading &&
      !saving &&
      (!enabled || (!pathsLoading && !pathsError && !contentBlocked))
  );

  onDestroy(() => {
    sequence++;
  });

  async function loadRules(reset = true) {
    const request = ++sequence;
    const selected = pathId;
    const orgId = $currentOrg.id;
    data = null;
    loadedOrgId = '';
    if (reset) {
      roleId = '';
      dueDays = undefined;
      enabled = true;
    }
    status = 'idle';
    loading = Boolean(selected);
    if (!selected) return;

    try {
      const [response] = await Promise.all([endpoint.$get({ param: { pathId: selected } }), refreshPaths()]);
      const result = await response.json();
      if (request !== sequence || orgId !== $currentOrg.id) return;

      if (result.success) {
        data = result.data;
        loadedOrgId = orgId;
      } else status = 'error';
    } catch {
      if (request === sequence) status = 'error';
    } finally {
      if (request === sequence) loading = false;
    }
  }

  function chooseRole(value: string) {
    roleId = value;
    const existing = data?.rules.find((rule) => rule.roleId === roleId);
    dueDays = existing?.dueDays ?? undefined;
    enabled = existing?.enabled ?? true;
    status = 'idle';
  }

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (!canSave || !selectedPath) return;

    const selected = pathId;
    const orgId = $currentOrg.id;
    const request = sequence;
    const signature = rolloutSignature(selectedPath);
    status = 'idle';
    saving = true;
    try {
      if (enabled) {
        await refreshPaths();
        await tick();
        if (request !== sequence || orgId !== $currentOrg.id) return;

        if (
          !selectedPath ||
          pathsLoading ||
          pathsError ||
          contentBlocked ||
          rolloutSignature(selectedPath) !== signature
        ) {
          status = 'changed';
          return;
        }
      }
      const response = await endpoint.$put({
        param: { pathId: selected },
        json: { roleId, enabled, dueDays: dueDays ?? null }
      });
      if (request !== sequence || orgId !== $currentOrg.id) return;

      if (!response.ok) {
        await loadRules(false);
        status = 'error';
        return;
      }

      await loadRules();
      if (pathId === selected && data) status = 'saved';
    } catch {
      if (request === sequence) status = 'error';
    } finally {
      saving = false;
    }
  }
</script>

<SectionCard title={$t('learning_paths.role_rules.title')} class="lg:col-span-2">
  <form class="grid gap-3" onsubmit={save} aria-busy={loading || saving}>
    <p class="ui:text-muted-foreground text-sm">{$t('learning_paths.role_rules.help')}</p>
    <div class="grid min-w-0 gap-3 md:grid-cols-3">
      <label class="grid min-w-0 gap-1.5 text-sm font-medium">
        {$t('learning_paths.admin.path')}
        <select
          class="ui:bg-card ui:focus-visible:ring-ring min-h-10 w-full min-w-0 rounded-lg border px-3 py-2 text-base outline-none focus-visible:ring-2 md:text-sm"
          value={pathId}
          disabled={saving}
          onchange={(event) => {
            pathId = event.currentTarget.value;
            void loadRules();
          }}
          data-testid="learning-path-rule-path"
        >
          <option value="">{$t('learning_paths.admin.choose_path')}</option>
          {#each paths as path (path.id)}<option value={path.id}>{path.title}</option>{/each}
        </select>
      </label>
      <label class="grid min-w-0 gap-1.5 text-sm font-medium">
        {$t('learning_paths.admin.job_role')}
        <select
          class="ui:bg-card ui:focus-visible:ring-ring min-h-10 w-full min-w-0 rounded-lg border px-3 py-2 text-base outline-none focus-visible:ring-2 md:text-sm"
          value={roleId}
          disabled={!selectedPath || loading || saving || !data}
          required
          onchange={(event) => chooseRole(event.currentTarget.value)}
          data-testid="learning-path-rule-role"
        >
          <option value="">{$t('learning_paths.admin.choose_role')}</option>
          {#each roles as role (role.id)}<option value={role.id}>{role.name}</option>{/each}
        </select>
      </label>
      <label class="grid min-w-0 gap-1.5 text-sm font-medium">
        {$t('learning_paths.role_rules.due')}
        <input
          class="ui:bg-card ui:focus-visible:ring-ring min-h-10 w-full min-w-0 rounded-lg border px-3 py-2 text-base outline-none focus-visible:ring-2 md:text-sm"
          type="number"
          min="1"
          max="365"
          step="1"
          disabled={!selectedPath || !roleId || loading || saving}
          bind:value={dueDays}
          data-testid="learning-path-rule-due"
        />
      </label>
    </div>
    <label class="flex items-center gap-2 text-sm">
      <input
        type="checkbox"
        bind:checked={enabled}
        disabled={!selectedPath || !roleId || loading || saving}
        data-testid="learning-path-rule-enabled"
      />
      {$t('learning_paths.role_rules.enable')}
    </label>
    {#if selectedPath}
      {#if !pathsError}
        {#key selectedPath.id}
          <LearningPathRolloutPreview
            path={selectedPath}
            checking={loading || pathsLoading}
            serverBlocked={data?.canAssign === false}
          />
        {/key}
      {:else}
        <p role="alert" class="ui:text-danger-foreground text-sm">{$t('learning_paths.rollout.load_error')}</p>
      {/if}
      <div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          class="h-auto min-h-10 max-w-full whitespace-normal text-left"
          disabled={loading || saving || pathsLoading}
          onclick={() => loadRules(false)}
          testId="learning-path-rollout-refresh"
        >
          {$t('learning_paths.rollout.refresh')}
        </Button>
      </div>
    {/if}
    {#if selectedRole && selectedPath}
      <p
        class="ui:text-muted-foreground text-sm [overflow-wrap:anywhere]"
        data-testid="learning-path-rule-target"
        data-enabled={enabled}
      >
        {$t(enabled ? 'learning_paths.rollout.rule_enabled' : 'learning_paths.rollout.rule_paused', {
          role: selectedRole.name
        })}
      </p>
    {/if}
    {#if selectedPath && contentBlocked}
      <p class="text-sm">{$t('learning_paths.role_rules.unavailable')}</p>
    {/if}
    {#if selectedPath && data?.rules.length}
      <ul class="grid min-w-0 gap-1.5 text-sm font-medium">
        {#each data.rules as rule (rule.roleId)}
          <li
            class="ui:bg-muted/25 flex flex-wrap items-center gap-2 rounded-lg border p-2.5"
            data-testid="learning-path-rule-row"
            data-enabled={rule.enabled}
          >
            <span class="min-w-0 font-medium [overflow-wrap:anywhere]">{rule.roleName}</span>
            <Badge variant={rule.enabled ? 'success' : 'secondary'}
              >{$t(rule.enabled ? 'learning_paths.role_rules.active' : 'learning_paths.role_rules.paused')}</Badge
            >
            {#if rule.dueDays}<span class="ui:text-muted-foreground"
                >{$t('learning_paths.role_rules.due_value', { days: rule.dueDays })}</span
              >{/if}
          </li>
        {/each}
      </ul>
    {/if}
    {#if status === 'saved'}<p role="status">{$t('learning_paths.role_rules.saved')}</p>{/if}
    {#if status === 'error'}<p role="alert">{$t('learning_paths.role_rules.error')}</p>{/if}
    {#if status === 'changed'}<p role="alert">{$t('learning_paths.rollout.changed')}</p>{/if}
    <div>
      <Button
        type="submit"
        class="min-h-10"
        disabled={!canSave}
        testId="learning-path-rule-save">{$t('learning_paths.role_rules.save')}</Button
      >
    </div>
  </form>
</SectionCard>
