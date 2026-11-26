<script lang="ts">
  import { Button } from '@cio/ui/base/button';
  import SectionCard from '$features/ui/section-card.svelte';
  import { t } from '$lib/utils/functions/translations';
  import { getIntlLocale } from '$lib/utils/functions/intl-locale';
  import { classroomio, type InferResponseType } from '$lib/utils/services/api';

  const endpoint = classroomio['learning-paths'][':pathId'].evaluation;
  type Summary = Extract<InferResponseType<typeof endpoint.$get>, { success: true }>['data'];
  let { paths }: { paths: { id: string; title: string; archivedAt: string | null }[] } = $props();

  const labels = {
    after_learning: 'learning_paths.evaluation.summary_learning',
    on_the_job: 'learning_paths.evaluation.summary_work'
  } as const;
  let pathId = $state('');
  let data = $state<Summary | null>(null);
  let enabled = $state(false);
  let loading = $state(false);
  let saving = $state(false);
  let status = $state<'idle' | 'error' | 'saved'>('idle');
  let sequence = 0;

  async function selectPath(value: string) {
    pathId = value;
    const request = ++sequence;
    status = 'idle';
    data = null;
    enabled = false;
    loading = Boolean(value);
    if (!value) return;
    try {
      const response = await endpoint.$get({ param: { pathId: value } });
      const result = await response.json();
      if (request !== sequence) return;
      if (result.success) {
        data = result.data;
        enabled = result.data.enabled;
      } else status = 'error';
    } catch {
      if (request === sequence) status = 'error';
    } finally {
      if (request === sequence) loading = false;
    }
  }

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (!data || !pathId || saving || enabled === data.enabled) return;
    saving = true;
    status = 'idle';
    try {
      const response = await endpoint.$put({ param: { pathId }, json: { enabled } });
      const result = await response.json();
      if (result.success && data) {
        data = { ...data, enabled: result.data.enabled };
        status = 'saved';
      } else status = 'error';
    } catch {
      status = 'error';
    } finally {
      saving = false;
    }
  }
</script>

<SectionCard
  title={$t('learning_paths.evaluation.panel_title')}
  description={$t('learning_paths.evaluation.panel_help')}
>
  <div class="min-w-0 space-y-3" aria-busy={loading || saving}>
    <label class="grid min-w-0 gap-1.5 text-sm font-medium">
      {$t('learning_paths.admin.path')}
      <select
        class="ui:bg-card ui:focus-visible:ring-ring min-h-10 w-full min-w-0 rounded-lg border px-3 py-2 text-base outline-none focus-visible:ring-2 md:text-sm"
        value={pathId}
        disabled={saving}
        data-testid="learning-path-evaluation-select"
        onchange={(event) => selectPath(event.currentTarget.value)}
      >
        <option value="">{$t('learning_paths.admin.choose_path')}</option>
        {#each paths as path (path.id)}
          <option value={path.id}
            >{path.title}{path.archivedAt ? ' · ' + $t('learning_paths.lifecycle.archived') : ''}</option
          >
        {/each}
      </select>
    </label>
    {#if data}
      <form
        class="ui:bg-muted/25 grid gap-3 rounded-lg border p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
        onsubmit={save}
      >
        <label class="flex min-w-0 items-start gap-2 text-sm">
          <input
            type="checkbox"
            class="mt-1"
            bind:checked={enabled}
            disabled={saving}
            data-testid="learning-path-evaluation-enabled"
          />
          <span>{$t('learning_paths.evaluation.enable')}</span>
        </label>
        <Button
          type="submit"
          class="min-h-10"
          loading={saving}
          disabled={enabled === data.enabled}
          testId="learning-path-evaluation-save">{$t('learning_paths.evaluation.save')}</Button
        >
      </form>
      <dl class="grid gap-3 sm:grid-cols-2" aria-label={$t('learning_paths.evaluation.panel_title')}>
        {#each data.phases as phase (phase.phase)}
          <div
            class="ui:bg-card min-w-0 rounded-lg border p-3"
            data-testid={'learning-path-evaluation-summary-' + phase.phase}
          >
            <dt class="text-sm font-medium">{$t(labels[phase.phase])}</dt>
            <dd class="ui:text-muted-foreground mt-1 text-xs">
              {$t('learning_paths.evaluation.count', { count: phase.count })}
            </dd>
            {#if phase.phase === 'on_the_job' && phase.notApplied}
              <dd class="ui:text-muted-foreground mt-1 text-xs">
                {$t('learning_paths.evaluation.not_applied_count', { count: phase.notApplied })}
              </dd>
            {/if}
            {#if phase.average !== null}
              <dd class="mt-1 text-lg font-semibold tabular-nums">
                {new Intl.NumberFormat(getIntlLocale(), { maximumFractionDigits: 1 }).format(phase.average)} / 5
              </dd>
            {:else}
              <dd class="ui:text-muted-foreground mt-1 text-xs">
                {$t('learning_paths.evaluation.privacy', { minimum: data.minimum })}
              </dd>
            {/if}
          </div>
        {/each}
      </dl>
    {/if}
    {#if status === 'saved'}<p role="status" class="ui:text-success-foreground text-sm">
        {$t('learning_paths.evaluation.saved')}
      </p>
    {:else if status === 'error'}<p role="alert" class="ui:text-danger-foreground text-sm">
        {$t('learning_paths.evaluation.error')}
      </p>
    {/if}
  </div>
</SectionCard>
