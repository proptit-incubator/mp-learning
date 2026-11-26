<script lang="ts">
  import { onDestroy, tick, untrack } from 'svelte';
  import { Button } from '@cio/ui/base/button';
  import * as Dialog from '@cio/ui/base/dialog';
  import * as Field from '@cio/ui/base/field';
  import { Input } from '@cio/ui/base/input';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import { Textarea } from '@cio/ui/base/textarea';
  import {
    PRACTICE_FOLLOW_UP_STATUSES,
    ZPracticeAssignmentUpdate,
    type TPracticeFollowUpStatus
  } from '@cio/utils/validation/practice';
  import SectionCard from '$features/ui/section-card.svelte';
  import { PracticeFollowUpApi } from '$features/practice/api/practice-follow-up.svelte';
  import type { TeamPracticeFollowUp } from '$features/practice/utils/types';
  import { locale, supportedLocale, t } from '$lib/utils/functions/translations';
  import { currentOrg } from '$lib/utils/store/org';
  import { profile } from '$lib/utils/store/user';

  let { refreshVersion }: { refreshVersion: number } = $props();
  const api = new PracticeFollowUpApi();
  const prefix = 'skills.team.follow_up';
  let status = $state<TPracticeFollowUpStatus>('awaiting');
  let requestedPage = $state(1);
  let refresh = $state(0);
  let data = $state.raw<TeamPracticeFollowUp | null>(null);
  let loading = $state(true);
  let failed = $state(false);
  let loadedScope = $state('');
  const fieldId = $props.id();
  let editing = $state.raw<TeamPracticeFollowUp['rows'][number] | null>(null);
  let editOrganizationId = $state('');
  let editActorId = '';
  let editScope = $state('');
  let dueDate = $state('');
  let note = $state('');
  let saving = $state(false);
  let editError = $state('');
  let feedback = $state<'saved' | 'stale' | null>(null);
  let saveController: AbortController | null = null;
  let disposed = false;
  let editorTrigger: HTMLElement | null = null;
  let filterGroup: HTMLElement | null = $state(null);

  const scope = $derived(`${$currentOrg.id}:${$profile.id}:${refreshVersion}:${refresh}:${status}:${requestedPage}`);
  const editCurrent = $derived(
    !!editing &&
      editScope === scope &&
      loadedScope === scope &&
      !loading &&
      data?.rows.includes(editing) &&
      editing.status === status &&
      !editing.completedAt
  );
  const dirty = $derived(!!editing && ((dueDate || null) !== editing.dueDate || note.trim() !== editing.note));

  onDestroy(() => {
    disposed = true;
    saveController?.abort();
  });

  const dateFormatter = $derived(
    new Intl.DateTimeFormat(supportedLocale($locale), { dateStyle: 'medium', timeZone: 'UTC' })
  );
  const completedFormatter = $derived(
    new Intl.DateTimeFormat(supportedLocale($locale), { dateStyle: 'medium', timeZone: 'Asia/Ho_Chi_Minh' })
  );

  $effect(() => {
    const selectedStatus = status;
    const page = requestedPage;
    const requestScope = scope;
    if (!$currentOrg.id || !$profile.id) return;

    const controller = new AbortController();
    untrack(() => {
      void load(requestScope, selectedStatus, page, controller.signal);
    });

    return () => controller.abort();
  });

  async function load(
    requestScope: string,
    selectedStatus: TPracticeFollowUpStatus,
    page: number,
    signal: AbortSignal
  ) {
    loading = true;
    failed = false;
    const result = await api.load(selectedStatus, page, signal);
    if (signal.aborted || requestScope !== scope) return;

    data = result;
    loadedScope = requestScope;
    failed = result === null;
    loading = false;
  }

  function selectStatus(next: TPracticeFollowUpStatus) {
    if (next === status) return;

    status = next;
    requestedPage = 1;
  }

  function openEditor(assignment: TeamPracticeFollowUp['rows'][number], trigger: HTMLElement) {
    if (
      loading ||
      loadedScope !== scope ||
      saving ||
      assignment.completedAt ||
      !data?.rows.includes(assignment) ||
      !$currentOrg.id ||
      !$profile.id
    )
      return;

    editOrganizationId = $currentOrg.id;
    editActorId = $profile.id;
    editScope = scope;
    editorTrigger = trigger;
    dueDate = assignment.dueDate ?? '';
    note = assignment.note;
    editError = '';
    feedback = null;
    editing = assignment;
  }

  function closeEditor(open: boolean) {
    if (!open && !saving) editing = null;
  }

  async function saveEdit() {
    const assignment = editing;
    if (!assignment || saving || !dirty) return;

    if (!editCurrent) {
      editing = null;
      feedback = 'stale';
      refresh += 1;
      return;
    }

    const nextDate = dueDate || null;
    const nextNote = note.trim();
    const parsed = ZPracticeAssignmentUpdate.safeParse({
      ...(nextDate !== assignment.dueDate ? { dueDate: nextDate } : {}),
      ...(nextNote !== assignment.note ? { note: nextNote } : {})
    });
    if (!parsed.success) {
      editError = 'invalid';
      return;
    }

    saving = true;
    editError = '';
    const controller = new AbortController();
    saveController = controller;
    try {
      const result = await api.update(editOrganizationId, assignment.id, parsed.data, controller.signal);
      if (disposed) return;

      if (editOrganizationId !== $currentOrg.id || editActorId !== $profile.id) {
        editing = null;
        return;
      }

      if (!editCurrent || result === 'stale') {
        editing = null;
        feedback = 'stale';
        refresh += 1;
      } else if (result === 'saved') {
        editing = null;
        feedback = 'saved';
        refresh += 1;
      } else {
        editError = 'save_failed';
      }
    } finally {
      if (!disposed) saving = false;
      saveController = null;
    }
  }
</script>

<div class="mb-6 min-w-0" data-testid="team-practice-follow-up">
  <SectionCard title={$t(`${prefix}.title`)} description={$t(`${prefix}.description`)}>
    <div bind:this={filterGroup} class="mb-3 grid grid-cols-3 gap-2" role="group" aria-label={$t(`${prefix}.filters`)}>
      {#each PRACTICE_FOLLOW_UP_STATUSES as filter (filter)}
        <Button
          variant={filter === status ? 'secondary' : 'outline'}
          class="h-auto! min-h-20 min-w-0 flex-col items-start! gap-1! px-2! py-3! text-left whitespace-normal! sm:px-4! {filter ===
          status
            ? 'ui:ring-ring ring-1'
            : ''}"
          aria-pressed={filter === status}
          onclick={() => selectStatus(filter)}
          testId={`team-practice-filter-${filter}`}
        >
          {#if data && loadedScope === scope}
            <span
              class="text-xl leading-none font-semibold tabular-nums {filter === 'overdue'
                ? 'ui:text-destructive'
                : filter === 'completed'
                  ? 'ui:text-success-foreground'
                  : ''}">{data.counts[filter]}</span
            >
          {:else}
            <span class="text-xl leading-none">—</span>
          {/if}
          <span class="w-full text-xs leading-tight break-words">{$t(`${prefix}.${filter}`)}</span>
        </Button>
      {/each}
    </div>

    <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
      <p class="ui:text-muted-foreground text-xs">{$t(`${prefix}.date_hint`)}</p>
      <Button size="sm" variant="outline" disabled={loading} onclick={() => (refresh += 1)}>
        {$t(`${prefix}.refresh`)}
      </Button>
    </div>

    {#if feedback}
      <p
        class="mb-3 text-sm break-words {feedback === 'saved' ? 'ui:text-success-foreground' : 'ui:text-destructive'}"
        role={feedback === 'saved' ? 'status' : 'alert'}
      >
        {$t(`${prefix}.${feedback}`)}
      </p>
    {/if}

    {#if loading || loadedScope !== scope}
      <div class="space-y-2" role="status" aria-label={$t(`${prefix}.loading`)}>
        <Skeleton class="h-24 w-full" />
        <Skeleton class="h-24 w-full" />
      </div>
    {:else if failed || !data}
      <div class="ui:bg-muted/30 rounded-lg p-4 text-sm" role="alert">
        <p>{$t(`${prefix}.error`)}</p>
        <Button size="sm" variant="outline" class="mt-3" onclick={() => (refresh += 1)}
          >{$t('mp_workspace.retry')}</Button
        >
      </div>
    {:else if !data.rows.length}
      <p class="ui:text-muted-foreground rounded-lg border border-dashed p-4 text-sm" role="status">
        {$t(`${prefix}.empty`)}
      </p>
    {:else}
      <ul class="divide-y rounded-lg border" aria-label={$t(`${prefix}.${status}`)}>
        {#each data.rows as assignment (assignment.id)}
          <li class="min-w-0 space-y-2 p-3 sm:p-4" data-testid="team-practice-follow-up-row">
            <div class="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
              <div class="min-w-0 flex-1 basis-40 break-words">
                <p class="text-sm font-semibold">{assignment.fullname}</p>
                <p class="ui:text-muted-foreground text-sm">{assignment.scenarioTitle}</p>
              </div>
              <span
                class="rounded-md px-2 py-1 text-xs font-medium {status === 'overdue'
                  ? 'ui:bg-destructive/10 ui:text-destructive'
                  : status === 'completed'
                    ? 'ui:bg-muted ui:text-success-foreground'
                    : 'ui:bg-muted ui:text-muted-foreground'}"
              >
                {$t(`${prefix}.${status}`)}
              </span>
            </div>
            <div class="ui:text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-xs">
              <span
                >{assignment.dueDate
                  ? $t(`${prefix}.due`, { date: dateFormatter.format(new Date(`${assignment.dueDate}T00:00:00Z`)) })
                  : $t(`${prefix}.no_due`)}</span
              >
              {#if assignment.completedAt}
                <span
                  >{$t(`${prefix}.completed_on`, {
                    date: completedFormatter.format(new Date(assignment.completedAt))
                  })}</span
                >
              {/if}
            </div>
            {#if assignment.note}
              <div class="ui:bg-muted/40 min-w-0 rounded-md p-2.5 text-sm">
                <p class="ui:text-muted-foreground mb-1 text-xs font-medium">{$t(`${prefix}.guidance`)}</p>
                <p class="break-words whitespace-pre-wrap">{assignment.note}</p>
              </div>
            {/if}
            {#if assignment.sourceCallId || assignment.completedCallId || !assignment.completedAt}
              <div class="flex flex-col items-start gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4">
                {#if assignment.sourceCallId}
                  <a
                    class="ui:text-primary inline-flex min-h-9 items-center text-sm font-medium underline underline-offset-4"
                    href={`/lms/practice/calls/${assignment.sourceCallId}`}
                  >
                    {$t(`${prefix}.view_original_attempt`)}
                  </a>
                {/if}
                {#if assignment.completedAt && assignment.completedCallId}
                  <a
                    class="ui:text-primary inline-flex min-h-9 items-center text-sm font-medium underline underline-offset-4"
                    href={`/lms/practice/calls/${assignment.completedCallId}`}
                  >
                    {$t(`${prefix}.${assignment.sourceCallId ? 'view_retake_attempt' : 'view_call'}`)}
                  </a>
                {:else if !assignment.completedAt}
                  <Button
                    size="sm"
                    variant="outline"
                    class="h-auto! min-h-9 whitespace-normal!"
                    disabled={saving}
                    aria-haspopup="dialog"
                    aria-label={$t(`${prefix}.edit_for`, { name: assignment.fullname, scenario: assignment.scenarioTitle })}
                    onclick={(event) => openEditor(assignment, event.currentTarget)}
                    testId="team-practice-edit"
                  >
                    {$t(`${prefix}.edit`)}
                  </Button>
                {/if}
              </div>
            {/if}
            {#if assignment.completedAt && assignment.sourceCallId && assignment.completedCallId && typeof assignment.sourceCallScore === 'number' && typeof assignment.completedCallScore === 'number'}
              <p class="ui:text-muted-foreground text-sm break-words">
                {$t(`${prefix}.ai_score_comparison`, {
                  original: assignment.sourceCallScore,
                  retake: assignment.completedCallScore
                })}
              </p>
            {/if}
            {#if assignment.qaComparison}
              {@const qa = assignment.qaComparison}
              {@const qaPrefix = `${prefix}.qa_comparison`}
              <div class="ui:border-border min-w-0 space-y-3 rounded-md border p-3 text-sm" data-testid="team-practice-qa-comparison">
                <p class="font-semibold">{$t(`${qaPrefix}.title`)}</p>
                <div class="grid grid-cols-2 gap-2">
                  <div class="ui:bg-muted/40 min-w-0 rounded-md p-2 break-words" data-testid="team-practice-qa-original">
                    <p class="ui:text-muted-foreground text-xs">{$t(`${qaPrefix}.original`)}</p>
                    <p class="font-medium">{$t(`${qaPrefix}.${qa.originalReviewed ? 'reviewed' : 'pending'}`)}</p>
                    {#if qa.scores}
                      <p>{$t(`${qaPrefix}.score`, { score: qa.scores.original })}</p>
                    {/if}
                  </div>
                  <div class="ui:bg-muted/40 min-w-0 rounded-md p-2 break-words" data-testid="team-practice-qa-retake">
                    <p class="ui:text-muted-foreground text-xs">{$t(`${qaPrefix}.retake`)}</p>
                    <p class="font-medium">{$t(`${qaPrefix}.${qa.retakeReviewed ? 'reviewed' : 'pending'}`)}</p>
                    {#if qa.scores}
                      <p>{$t(`${qaPrefix}.score`, { score: qa.scores.retake })}</p>
                    {/if}
                  </div>
                </div>
                {#if qa.originalReviewed && qa.retakeReviewed && !qa.scores}
                  <p class="ui:text-muted-foreground text-xs">{$t(`${qaPrefix}.score_unavailable`)}</p>
                {/if}
                {#if qa.checklist}
                  {#if qa.checklist.criteria.length}
                    <details class="min-w-0" data-testid="team-practice-qa-checklist">
                      <summary class="ui:focus-visible:ring-ring min-h-9 cursor-pointer break-words rounded font-medium focus-visible:ring-2">
                        {$t(`${qaPrefix}.criteria`, { count: qa.checklist.criteria.length })}
                      </summary>
                      <ul class="ui:border-border mt-2 divide-y rounded-md border">
                        {#each qa.checklist.criteria as criterion (criterion.label)}
                          <li class="min-w-0 space-y-2 p-2" data-testid="team-practice-qa-criterion">
                            <p class="font-medium break-words">{criterion.label}</p>
                            <dl class="grid grid-cols-2 gap-2 text-xs">
                              <div class="min-w-0 break-words">
                                <dt class="ui:text-muted-foreground">{$t(`${qaPrefix}.original`)}</dt>
                                <dd>{$t(`practice.review_checklist.${criterion.originalMark?.toLowerCase() ?? 'unmarked'}`)}</dd>
                              </div>
                              <div class="min-w-0 break-words">
                                <dt class="ui:text-muted-foreground">{$t(`${qaPrefix}.retake`)}</dt>
                                <dd>{$t(`practice.review_checklist.${criterion.retakeMark?.toLowerCase() ?? 'unmarked'}`)}</dd>
                              </div>
                            </dl>
                            {#if criterion.originalMark === 'NEEDS_COACHING' && criterion.retakeMark === 'ACHIEVED'}
                              <p class="ui:text-success-foreground text-xs font-medium">{$t(`${qaPrefix}.improved`)}</p>
                            {:else if criterion.originalMark === 'ACHIEVED' && criterion.retakeMark === 'NEEDS_COACHING'}
                              <p class="ui:text-destructive text-xs font-medium">{$t(`${qaPrefix}.regressed`)}</p>
                            {/if}
                          </li>
                        {/each}
                      </ul>
                    </details>
                  {:else}
                    <p class="ui:text-muted-foreground text-xs">{$t(`${qaPrefix}.no_matched_criteria`)}</p>
                  {/if}
                  {#if qa.checklist.unmatchedCount}
                    <p class="ui:text-muted-foreground text-xs">
                      {$t(`${qaPrefix}.unmatched`, { count: qa.checklist.unmatchedCount })}
                    </p>
                  {/if}
                {/if}
              </div>
            {/if}
          </li>
        {/each}
      </ul>
      {#if data.totalPages > 1}
        <div class="mt-3 flex flex-wrap items-center justify-between gap-2">
          <p class="ui:text-muted-foreground text-xs" aria-live="polite">
            {$t(`${prefix}.page`, { page: data.page, totalPages: data.totalPages })}
          </p>
          <div class="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={data.page === 1}
              onclick={() => (requestedPage = data!.page - 1)}>{$t(`${prefix}.previous`)}</Button
            >
            <Button
              size="sm"
              variant="outline"
              disabled={data.page === data.totalPages}
              onclick={() => (requestedPage = data!.page + 1)}>{$t(`${prefix}.next`)}</Button
            >
          </div>
        </div>
      {/if}
    {/if}
  </SectionCard>
</div>

<Dialog.Root open={!!editing} onOpenChange={closeEditor}>
  <Dialog.Content
    class="max-h-[90dvh] w-[95%]! max-w-md! min-w-0! grid-cols-[minmax(0,1fr)] overflow-x-hidden overflow-y-auto"
    showCloseButton={!saving}
    onEscapeKeydown={(event) => saving && event.preventDefault()}
    onInteractOutside={(event) => saving && event.preventDefault()}
    onCloseAutoFocus={(event) => {
      event.preventDefault();
      void tick().then(() => {
        if (disposed) return;

        const target = editorTrigger?.isConnected
          ? editorTrigger
          : filterGroup?.querySelector<HTMLElement>('[aria-pressed="true"]');
        target?.focus();
      });
    }}
  >
    <Dialog.Header class="min-w-0 pr-4">
      <Dialog.Title>{$t(`${prefix}.edit`)}</Dialog.Title>
      <Dialog.Description>{$t(`${prefix}.edit_description`)}</Dialog.Description>
    </Dialog.Header>
    {#if editing}
      <div class="ui:bg-muted/40 min-w-0 rounded-lg p-3 break-words">
        <p class="font-medium">{editing.fullname}</p>
        <p class="ui:text-muted-foreground text-sm">{editing.scenarioTitle}</p>
      </div>
      <Field.Group class="min-w-0">
        <Field.Field>
          <Field.Label for={`${fieldId}-date`}>{$t('skills.team.actions.coaching.due_date')}</Field.Label>
          <Input
            id={`${fieldId}-date`}
            type="date"
            class="min-w-0"
            bind:value={dueDate}
            disabled={saving || !editCurrent}
          />
          <Button
            size="sm"
            variant="outline"
            class="self-start whitespace-normal!"
            disabled={saving || !editCurrent || !dueDate}
            onclick={() => (dueDate = '')}
          >
            {$t(`${prefix}.clear_due`)}
          </Button>
        </Field.Field>
        <Field.Field>
          <Field.Label for={`${fieldId}-note`}>{$t('skills.team.actions.coaching.note')}</Field.Label>
          <Textarea
            id={`${fieldId}-note`}
            bind:value={note}
            maxlength={500}
            rows={4}
            disabled={saving || !editCurrent}
          />
          <Field.Description>{$t(`${prefix}.clear_note_hint`)}</Field.Description>
        </Field.Field>
      </Field.Group>
      {#if !editCurrent}
        <p class="ui:text-destructive text-sm" role="alert">{$t(`${prefix}.stale`)}</p>
      {:else if editError}
        <p class="ui:text-destructive text-sm" role="alert">{$t(`${prefix}.${editError}`)}</p>
      {/if}
      <Dialog.Footer class="flex-col-reverse! gap-2 sm:flex-row!">
        <Button size="sm" variant="outline" disabled={saving} onclick={() => closeEditor(false)}
          >{$t('common.cancel')}</Button
        >
        <Button
          size="sm"
          loading={saving}
          disabled={saving || !editCurrent || !dirty}
          onclick={saveEdit}
          testId="team-practice-edit-save"
        >
          {$t('common.save_changes')}
        </Button>
      </Dialog.Footer>
    {/if}
  </Dialog.Content>
</Dialog.Root>
