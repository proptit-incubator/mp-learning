<script lang="ts">
  import { tick } from 'svelte';
  import { Badge } from '@cio/ui/base/badge';
  import { Button } from '@cio/ui/base/button';
  import * as Dialog from '@cio/ui/base/dialog';
  import Archive from '@lucide/svelte/icons/archive';
  import ArchiveRestore from '@lucide/svelte/icons/archive-restore';
  import Copy from '@lucide/svelte/icons/copy';
  import SectionCard from '$features/ui/section-card.svelte';
  import { t } from '$lib/utils/functions/translations';
  import { classroomio } from '$lib/utils/services/api';

  type Path = {
    id: string;
    title: string;
    archivedAt: string | null;
    basedOnTitle?: string | null;
    deadlineRemindersEnabled: boolean;
  };
  let {
    paths,
    onUpdated,
    onUseAsTemplate
  }: { paths: Path[]; onUpdated: () => Promise<void>; onUseAsTemplate: (id: string) => Promise<void> } = $props();
  let selectedId = $state('');
  let confirmOpen = $state(false);
  let templateOpen = $state(false);
  let archiveTrigger = $state<HTMLElement | null>(null);
  let templateTrigger = $state<HTMLElement | null>(null);
  let queuedTemplate: string | null = null;

  function restoreArchiveFocus(event: Event) {
    event.preventDefault();
    void tick().then(() => archiveTrigger?.focus());
  }

  async function restoreTemplateFocus(event: Event) {
    event.preventDefault();
    const next = queuedTemplate;
    queuedTemplate = null;
    await tick();
    if (next) await onUseAsTemplate(next);
    else templateTrigger?.focus();
  }
  let saving = $state(false);
  let message = $state<'idle' | 'archived' | 'restored' | 'error'>('idle');
  let reminderMessage = $state<'idle' | 'saved' | 'error'>('idle');
  const selected = $derived(paths.find((path) => path.id === selectedId));
  const archiving = $derived(!selected?.archivedAt);

  async function saveReminder() {
    if (!selected || selected.archivedAt || saving) return;
    saving = true;
    reminderMessage = 'idle';
    try {
      const response = await classroomio['learning-paths'][':pathId'].reminders.$put({
        param: { pathId: selected.id },
        json: { enabled: !selected.deadlineRemindersEnabled }
      });
      if (!response.ok) throw new Error('Reminder setting failed');
      await onUpdated();
      reminderMessage = 'saved';
    } catch {
      reminderMessage = 'error';
    } finally {
      saving = false;
    }
  }

  async function save() {
    if (!selected || saving) return;
    saving = true;
    message = 'idle';
    const archived = archiving;
    try {
      const response = await classroomio['learning-paths'][':pathId'].lifecycle.$put({
        param: { pathId: selected.id },
        json: { archived }
      });
      if (!response.ok) {
        message = 'error';
        return;
      }
      await onUpdated();
      saving = false;
      confirmOpen = false;
      message = archived ? 'archived' : 'restored';
    } catch {
      message = 'error';
    } finally {
      saving = false;
    }
  }
</script>

<SectionCard title={$t('learning_paths.lifecycle.title')} description={$t('learning_paths.lifecycle.help')}>
  <div class="ui:bg-muted/25 grid min-w-0 items-end gap-3 rounded-lg border p-3 sm:grid-cols-[minmax(0,1fr)_auto]">
    <label class="grid min-w-0 gap-1.5 text-sm font-medium">
      {$t('learning_paths.admin.path')}
      <select
        class="ui:bg-card ui:focus-visible:ring-ring min-h-10 w-full min-w-0 rounded-lg border px-3 py-2 text-base outline-none focus-visible:ring-2 md:text-sm"
        bind:value={selectedId}
        onchange={() => {
          message = 'idle';
          reminderMessage = 'idle';
        }}
        disabled={saving}
        data-testid="learning-path-lifecycle-select"
      >
        <option value="">{$t('learning_paths.admin.choose_path')}</option>
        {#each paths as path (path.id)}
          <option value={path.id}
            >{path.title}{path.archivedAt ? ' · ' + $t('learning_paths.lifecycle.archived') : ''}</option
          >
        {/each}
      </select>
    </label>
    <div class="flex flex-wrap gap-2">
      <Button
        type="button"
        class="min-h-10"
        disabled={!selected || saving}
        bind:ref={templateTrigger}
        testId="learning-path-template-open"
        onclick={() => (templateOpen = true)}
      >
        <Copy aria-hidden="true" />{$t('learning_paths.version.use_template')}
      </Button>
      <Button
        type="button"
        class="min-h-10"
        variant="outline"
        disabled={!selected || saving}
        bind:ref={archiveTrigger}
        testId="learning-path-lifecycle-open"
        onclick={() => {
          message = 'idle';
          confirmOpen = true;
        }}
      >
        {#if archiving}<Archive aria-hidden="true" />{$t('learning_paths.lifecycle.archive')}
        {:else}<ArchiveRestore aria-hidden="true" />{$t('learning_paths.lifecycle.restore')}{/if}
      </Button>
    </div>
  </div>
  {#if selected}
    {#if !selected.archivedAt}
      <div class="ui:bg-muted/25 mt-3 space-y-2 rounded-lg border p-3">
        <p class="text-sm font-semibold">{$t('learning_paths.reminders.title')}</p>
        <p class="ui:text-muted-foreground text-sm">{$t('learning_paths.reminders.help')}</p>
        <Button
          type="button"
          variant="outline"
          class="min-h-10"
          disabled={saving}
          testId="learning-path-reminder-toggle"
          data-enabled={selected.deadlineRemindersEnabled}
          onclick={saveReminder}
        >
          {$t(
            selected.deadlineRemindersEnabled ? 'learning_paths.reminders.disable' : 'learning_paths.reminders.enable'
          )}
        </Button>
        {#if reminderMessage === 'saved'}
          <p role="status" class="text-sm">{$t('learning_paths.reminders.saved')}</p>
        {:else if reminderMessage === 'error'}
          <p role="alert" class="text-sm">{$t('learning_paths.reminders.error')}</p>
        {/if}
      </div>
    {/if}
    {#if selected.basedOnTitle}<p class="ui:text-muted-foreground mt-3 text-sm">
        {$t('learning_paths.version.based_on', { title: selected.basedOnTitle })}
      </p>{/if}
    <div class="mt-3 flex flex-wrap items-center gap-2">
      <Badge
        variant={archiving ? 'info' : 'secondary'}
        data-testid="learning-path-lifecycle-state"
        data-archived={!archiving}
      >
        {$t(archiving ? 'learning_paths.lifecycle.active' : 'learning_paths.lifecycle.archived')}
      </Badge>
      {#if message !== 'idle' && message !== 'error'}
        <p role="status" class="ui:text-success-foreground text-sm">
          {$t('learning_paths.lifecycle.' + message + '_success')}
        </p>
      {/if}
    </div>
  {/if}
</SectionCard>

<Dialog.Root bind:open={confirmOpen}>
  <Dialog.Content onCloseAutoFocus={restoreArchiveFocus}>
    <Dialog.Header>
      <Dialog.Title
        >{$t(archiving ? 'learning_paths.lifecycle.archive' : 'learning_paths.lifecycle.restore')}</Dialog.Title
      >
      <Dialog.Description>
        <strong>{selected?.title}</strong><br />
        {$t(archiving ? 'learning_paths.lifecycle.archive_effect' : 'learning_paths.lifecycle.restore_effect')}
      </Dialog.Description>
    </Dialog.Header>
    {#if message === 'error'}<p role="alert" class="ui:text-danger-foreground text-sm">
        {$t('learning_paths.lifecycle.error')}
      </p>{/if}
    <Dialog.Footer>
      <Button type="button" class="min-h-10" variant="outline" disabled={saving} onclick={() => (confirmOpen = false)}>
        {$t('learning_paths.lifecycle.cancel')}
      </Button>
      <Button type="button" class="min-h-10" loading={saving} testId="learning-path-lifecycle-confirm" onclick={save}>
        {$t(archiving ? 'learning_paths.lifecycle.archive' : 'learning_paths.lifecycle.restore')}
      </Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>

<Dialog.Root bind:open={templateOpen}>
  <Dialog.Content onCloseAutoFocus={restoreTemplateFocus}>
    <Dialog.Header>
      <Dialog.Title>{$t('learning_paths.version.use_template')}</Dialog.Title>
      <Dialog.Description>{$t('learning_paths.version.copy_effect')}</Dialog.Description>
    </Dialog.Header>
    <Dialog.Footer>
      <Button type="button" variant="outline" class="min-h-10" onclick={() => (templateOpen = false)}>
        {$t('learning_paths.lifecycle.cancel')}
      </Button>
      <Button
        type="button"
        class="min-h-10"
        disabled={!selected}
        testId="learning-path-template-confirm"
        onclick={async () => {
          if (!selected) return;
          queuedTemplate = selected.id;
          templateOpen = false;
        }}
      >
        {$t('learning_paths.version.copy_action')}
      </Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
