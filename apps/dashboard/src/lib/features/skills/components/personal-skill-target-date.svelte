<script lang="ts">
  import { tick } from 'svelte';
  import { Badge } from '@cio/ui/base/badge';
  import { Button } from '@cio/ui/base/button';
  import { InputField } from '@cio/ui/custom/input-field';
  import CalendarDays from '@lucide/svelte/icons/calendar-days';
  import { locale, t } from '$lib/utils/functions/translations';
  import { formatPersonalTargetDate, personalTargetDateStatus } from '../utils/personal-skill-target-date';

  interface Props {
    skillId: string;
    targetDate: string | null;
    now: Date;
    disabled: boolean;
    onSave: (targetDate: string | null) => Promise<string | null>;
  }

  let { skillId, targetDate, now, disabled, onSave }: Props = $props();
  let editing = $state(false);
  let draft = $state<string | number | null>('');
  let errorKey = $state('');
  let saving = $state(false);
  let editorRoot: HTMLDivElement;

  function edit() {
    draft = targetDate ?? '';
    errorKey = '';
    editing = true;
  }

  async function closeEditor() {
    editing = false;
    errorKey = '';
    await tick();
    editorRoot?.querySelector('button')?.focus();
  }

  async function save(value: string | null) {
    if (disabled || saving) return;

    saving = true;
    errorKey = '';
    const error = await onSave(value);
    saving = false;
    if (error) {
      errorKey = error;
      await tick();
      editorRoot?.querySelector('input')?.focus();
      return;
    }

    await closeEditor();
  }
</script>

<div
  bind:this={editorRoot}
  class="ui:bg-muted/30 min-w-0 space-y-3 rounded-lg p-3"
  data-testid="personal-skill-target-date"
>
  {#if editing}
    <InputField
      name={'personal-skill-date-' + skillId}
      testId="personal-skill-date-input"
      label={$t('skills.plan.date_label')}
      type="date"
      bind:value={draft}
      inputClassName="min-h-11"
      autoFocus
      isDisabled={disabled || saving}
      onInput={() => (errorKey = '')}
      errorMessage={errorKey ? $t(errorKey) : ''}
    />
    <div class="flex flex-wrap gap-2">
      <Button
        size="sm"
        class="min-h-11"
        disabled={disabled || saving || !draft}
        loading={saving}
        onclick={() => save(String(draft))}
        testId="personal-skill-date-save"
      >
        {$t('skills.plan.date_save')}
      </Button>
      {#if targetDate}
        <Button
          size="sm"
          variant="outline"
          class="min-h-11"
          disabled={disabled || saving}
          onclick={() => save(null)}
          testId="personal-skill-date-clear"
        >
          {$t('skills.plan.date_clear')}
        </Button>
      {/if}
      <Button size="sm" variant="outline" class="min-h-11" disabled={disabled || saving} onclick={closeEditor}>
        {$t('skills.plan.date_cancel')}
      </Button>
    </div>
  {:else}
    <div class="flex flex-wrap items-center gap-2">
      <CalendarDays size={16} class="ui:text-muted-foreground shrink-0" aria-hidden="true" />
      <p class="text-sm font-medium">{$t('skills.plan.date_label')}</p>
      {#if targetDate}
        <Badge variant="secondary">{$t('skills.plan.date_status.' + personalTargetDateStatus(targetDate, now))}</Badge>
      {/if}
    </div>
    {#if targetDate}
      <time
        datetime={targetDate}
        class="block text-sm font-medium tabular-nums"
        data-testid="personal-skill-saved-date"
      >
        {formatPersonalTargetDate(targetDate, $locale)}
      </time>
    {:else}
      <p class="ui:text-muted-foreground text-sm">{$t('skills.plan.date_unset')}</p>
    {/if}
    <Button size="sm" variant="outline" class="min-h-11" {disabled} onclick={edit} testId="personal-skill-date-edit">
      {$t(targetDate ? 'skills.plan.date_edit' : 'skills.plan.date_add')}
    </Button>
  {/if}
</div>
