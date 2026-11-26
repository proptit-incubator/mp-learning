<script lang="ts">
  import { onDestroy } from 'svelte';
  import { SvelteSet } from 'svelte/reactivity';
  import * as Dialog from '@cio/ui/base/dialog';
  import * as Field from '@cio/ui/base/field';
  import { Button } from '@cio/ui/base/button';
  import { Checkbox } from '@cio/ui/base/checkbox';
  import { Input } from '@cio/ui/base/input';
  import { Textarea } from '@cio/ui/base/textarea';
  import { PRACTICE_ASSIGNMENT_MAX_PEOPLE, ZPracticeAssignmentCreate } from '@cio/utils/validation/practice';

  import { practiceApi } from '$features/practice/api/practice.svelte';
  import { t } from '$lib/utils/functions/translations';
  import { isCoachingSelectionValid } from '../utils/coaching-assignment';
  import type { TeamSkillMember, TeamSkills } from '../utils/types';

  interface Props {
    item: TeamSkills['actions']['weakSkills'][number];
    eligibleMembers: TeamSkillMember[];
    isCurrent: () => boolean;
    onAssigned?: () => void;
  }

  let { item, eligibleMembers: eligible, isCurrent, onAssigned }: Props = $props();
  const fieldId = $props.id();
  const selectedIds = new SvelteSet<string>();
  let open = $state(false);
  let submitting = $state(false);
  let dueDate = $state('');
  let note = $state('');
  let error = $state('');
  let result = $state<{ assigned: number; skipped: number } | null>(null);
  let disposed = false;

  const eligibleIds = $derived(new Set(eligible.map((member) => member.profileId)));
  const selectedCount = $derived(selectedIds.size);
  const validSelection = $derived(isCoachingSelectionValid(selectedIds, eligibleIds));

  onDestroy(() => {
    disposed = true;
  });

  function selectAll() {
    if (eligible.length > PRACTICE_ASSIGNMENT_MAX_PEOPLE) return;

    selectedIds.clear();
    for (const member of eligible) selectedIds.add(member.profileId);
  }

  function handleOpenChange(nextOpen: boolean) {
    if (submitting) return;

    if (nextOpen) {
      if (!isCurrent() || !item.scenario || !eligible.length || practiceApi.isAssigning) return;

      selectedIds.clear();
      selectAll();
      dueDate = '';
      note = '';
      error = '';
      result = null;
    }

    open = nextOpen;
  }

  function changeSelection(profileId: string, checked: boolean) {
    if (submitting || result || !isCurrent() || !eligibleIds.has(profileId)) return;

    if (checked && selectedIds.size < PRACTICE_ASSIGNMENT_MAX_PEOPLE) selectedIds.add(profileId);
    if (!checked) selectedIds.delete(profileId);
  }

  async function submit() {
    if (!open || submitting || result || practiceApi.isAssigning) return;

    if (!isCurrent() || !item.scenario || !validSelection) {
      error = 'skills.team.actions.coaching.scope_changed';
      return;
    }

    const parsed = ZPracticeAssignmentCreate.safeParse({
      scenarioId: item.scenario.id,
      profileIds: [...selectedIds],
      dueDate: dueDate || null,
      note
    });
    if (!parsed.success) {
      error = 'skills.team.actions.coaching.invalid';
      return;
    }

    error = '';
    submitting = true;
    try {
      const { scenarioId, profileIds, dueDate, note } = parsed.data;
      const assigned = await practiceApi.assign(scenarioId, profileIds, dueDate, note);
      if (disposed || !isCurrent()) return;

      if (assigned === null) {
        error = 'skills.team.actions.coaching.failed';
        return;
      }

      result = { assigned, skipped: profileIds.length - assigned };
      if (assigned > 0) onAssigned?.();
    } catch {
      if (!disposed && isCurrent()) error = 'skills.team.actions.coaching.failed';
    } finally {
      submitting = false;
    }
  }
</script>

<div class="flex min-w-0 flex-wrap items-center gap-2">
  {#if result && !open}
    <span class="ui:text-muted-foreground text-xs" role="status">
      {$t('skills.team.actions.coaching.result', result)}
    </span>
  {/if}
  <Dialog.Root {open} onOpenChange={handleOpenChange}>
    <Dialog.Trigger disabled={!isCurrent() || !eligible.length || practiceApi.isAssigning}>
      {#snippet child({ props })}
        <Button {...props} size="sm" variant="outline" testId="team-coaching-open">
          {$t('skills.team.actions.coaching.open')}
        </Button>
      {/snippet}
    </Dialog.Trigger>
    <Dialog.Content
      class="max-h-[90dvh] w-[95%]! min-w-0! max-w-xl! grid-cols-[minmax(0,1fr)] overflow-x-hidden overflow-y-auto"
      showCloseButton={!submitting}
      onEscapeKeydown={(event) => submitting && event.preventDefault()}
      onInteractOutside={(event) => submitting && event.preventDefault()}
    >
      <Dialog.Header class="min-w-0 pr-4">
        <Dialog.Title>{$t('skills.team.actions.coaching.title')}</Dialog.Title>
        <Dialog.Description>{$t('skills.team.actions.coaching.description')}</Dialog.Description>
      </Dialog.Header>

      <div class="ui:bg-muted/50 min-w-0 rounded-lg p-3">
        <p class="ui:text-muted-foreground text-xs break-words">{item.name}</p>
        <p class="font-medium break-words">{item.scenario?.title}</p>
      </div>

      <Field.Group class="min-w-0">
        <Field.Set class="min-w-0">
          <Field.Legend>{$t('skills.team.actions.coaching.learners', { count: eligible.length })}</Field.Legend>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <p class="text-sm font-medium" aria-live="polite">
              {$t('skills.team.actions.coaching.selected', { count: selectedCount })}
            </p>
            <div class="flex flex-wrap gap-1">
              {#if eligible.length <= PRACTICE_ASSIGNMENT_MAX_PEOPLE}
                <Button size="sm" variant="ghost" disabled={submitting || !!result} onclick={selectAll}>
                  {$t('skills.team.actions.coaching.select_all')}
                </Button>
              {/if}
              <Button size="sm" variant="ghost" disabled={submitting || !!result} onclick={() => selectedIds.clear()}>
                {$t('skills.team.actions.coaching.clear')}
              </Button>
            </div>
          </div>
          {#if eligible.length > PRACTICE_ASSIGNMENT_MAX_PEOPLE}
            <Field.Description>
              {$t('skills.team.actions.coaching.limit', { max: PRACTICE_ASSIGNMENT_MAX_PEOPLE })}
            </Field.Description>
          {/if}
          <ul class="max-h-48 divide-y overflow-y-auto rounded-md border">
            {#each eligible as member, index (member.profileId)}
              {@const checked = selectedIds.has(member.profileId)}
              {@const checkboxId = `${fieldId}-learner-${index}`}
              <li class="flex min-w-0 items-center gap-3 px-3">
                <Checkbox
                  id={checkboxId}
                  {checked}
                  disabled={submitting || !!result || (!checked && selectedCount >= PRACTICE_ASSIGNMENT_MAX_PEOPLE)}
                  onCheckedChange={(value) => changeSelection(member.profileId, value)}
                />
                <Field.Label for={checkboxId} class="min-h-11 min-w-0 flex-1 cursor-pointer items-center py-2 break-words">
                  <span class="min-w-0 break-words">
                    <span class="block">{member.fullname}</span>
                    {#if member.employeeCode}
                      <span class="ui:text-muted-foreground block text-xs font-normal">{member.employeeCode}</span>
                    {/if}
                  </span>
                </Field.Label>
              </li>
            {/each}
          </ul>
        </Field.Set>
        <Field.Separator />
        <Field.Set class="min-w-0">
          <Field.Legend>{$t('skills.team.actions.coaching.details')}</Field.Legend>
          <Field.Group>
            <Field.Field>
              <Field.Label for={`${fieldId}-date`}>{$t('skills.team.actions.coaching.due_date')}</Field.Label>
              <Input id={`${fieldId}-date`} type="date" bind:value={dueDate} disabled={submitting || !!result} />
            </Field.Field>
            <Field.Field>
              <Field.Label for={`${fieldId}-note`}>{$t('skills.team.actions.coaching.note')}</Field.Label>
              <Textarea
                id={`${fieldId}-note`}
                bind:value={note}
                maxlength={500}
                rows={3}
                disabled={submitting || !!result}
                placeholder={$t('skills.team.actions.coaching.note_placeholder')}
              />
              <Field.Description>{$t('skills.team.actions.coaching.note_hint')}</Field.Description>
            </Field.Field>
          </Field.Group>
        </Field.Set>
      </Field.Group>

      <Dialog.Footer sticky class="flex-col! items-stretch!">
        {#if error}
          <p class="ui:text-destructive text-sm" role="alert">{$t(error)}</p>
        {/if}
        {#if result}
          <p class="ui:text-success-foreground text-sm font-medium" role="status">
            {$t('skills.team.actions.coaching.result', result)}
          </p>
        {/if}
        <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button size="sm" variant="outline" disabled={submitting} onclick={() => handleOpenChange(false)}>
            {$t(result ? 'skills.team.actions.coaching.close' : 'common.cancel')}
          </Button>
          {#if !result}
            <Button
              size="sm"
              loading={submitting}
              disabled={!isCurrent() || !validSelection || practiceApi.isAssigning}
              onclick={submit}
              testId="team-coaching-confirm"
            >
              {$t('skills.team.actions.coaching.confirm', { count: selectedCount })}
            </Button>
          {/if}
        </div>
      </Dialog.Footer>
    </Dialog.Content>
  </Dialog.Root>
</div>
