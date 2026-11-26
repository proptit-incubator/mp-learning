<script lang="ts">
  import { Badge } from '@cio/ui/base/badge';
  import { Button } from '@cio/ui/base/button';
  import { classroomio } from '$lib/utils/services/api';
  import { ApiError } from '$lib/utils/services/api/types';
  import { t } from '$lib/utils/functions/translations';
  import type { RenewalDiagnosticConfig } from '@cio/utils/validation/course';

  let { courseId, sections }: { courseId: string; sections: { id: string; title: string }[] } = $props();
  const endpoint = classroomio.course[':courseId'].recertification.diagnostic.author;
  const prefix = 'enrollment.renewal_diagnostic';
  let questions = $state<RenewalDiagnosticConfig['questions']>([]);
  let currentConfig = $state<RenewalDiagnosticConfig | null>(null);
  let status = $state<'loading' | 'ready' | 'hidden' | 'load_error'>('loading');
  let message = $state<'author_invalid' | 'author_saved' | 'author_error' | 'author_disabled' | null>(null);
  let busy = $state(false);
  let confirmDisable = $state(false);
  let refresh = $state(0);
  let version = 0;
  const availableSections = $derived(sections.filter((section) => section.id !== 'ungrouped' && section.title.trim()));
  const sectionIds = $derived(new Set(availableSections.map((section) => section.id)));
  const changed = $derived(JSON.stringify(questions) !== JSON.stringify(currentConfig?.questions ?? []));
  const valid = $derived(
    questions.length > 0 &&
      questions.every(
        (question) =>
          sectionIds.has(question.sectionId) &&
          question.text.trim() &&
          question.options.length >= 2 &&
          question.options.every((option) => option.text.trim()) &&
          question.options.some((option) => option.id === question.correctOptionId)
      )
  );
  const inputClass =
    'ui:bg-background ui:border-input ui:focus-visible:ring-ring w-full min-w-0 min-h-11 rounded-md border px-3 text-sm focus-visible:ring-2 focus-visible:outline-none';

  $effect(() => {
    const id = courseId;
    void refresh;
    const current = ++version;
    const controller = new AbortController();
    status = 'loading';
    message = null;
    busy = false;
    confirmDisable = false;
    void load(id, current, controller.signal);
    return () => {
      controller.abort();
      version++;
    };
  });

  function setConfig(config: RenewalDiagnosticConfig | null) {
    currentConfig = config;
    questions = config ? structuredClone(config.questions) : [];
  }

  async function load(id: string, current: number, signal: AbortSignal) {
    try {
      const response = await endpoint.$get({ param: { courseId: id } }, { init: { signal } });
      const result = await response.json();
      if (signal.aborted || version !== current) return;
      if (!result.success) {
        status = 'load_error';
        return;
      }
      setConfig(result.data.config);
      status = 'ready';
    } catch (error) {
      if (signal.aborted || version !== current) return;
      status = error instanceof ApiError && (error.status === 403 || error.status === 404) ? 'hidden' : 'load_error';
    }
  }

  function option() {
    return { id: crypto.randomUUID(), text: '' };
  }

  function addQuestion() {
    if (questions.length >= 12 || !availableSections.length) return;
    questions.push({
      id: crypto.randomUUID(),
      sectionId: availableSections.length === 1 ? availableSections[0]!.id : '',
      text: '',
      options: [option(), option()],
      correctOptionId: ''
    });
    message = null;
  }

  async function save(disable = false) {
    if (busy || status !== 'ready') return;
    if (!disable && !valid) {
      message = 'author_invalid';
      return;
    }
    const current = version;
    busy = true;
    message = null;
    try {
      const response = await endpoint.$put({
        param: { courseId },
        json: { config: disable ? null : { questions: $state.snapshot(questions) } }
      });
      const result = await response.json();
      if (version !== current) return;
      if (!result.success) {
        message = 'author_error';
        return;
      }
      setConfig(result.data.config);
      confirmDisable = false;
      message = disable ? 'author_disabled' : 'author_saved';
    } catch {
      if (version === current) message = 'author_error';
    } finally {
      if (version === current) busy = false;
    }
  }
</script>

{#if status === 'load_error'}
  <div class="ui:border-border grid gap-2 rounded-lg border p-4" role="status">
    <p class="text-sm">{$t(`${prefix}.author_load_error`)}</p>
    <div>
      <Button variant="outline" type="button" class="min-h-11" onclick={() => refresh++}>{$t(`${prefix}.retry`)}</Button
      >
    </div>
  </div>
{:else if status === 'ready'}
  <section
    class="ui:border-border ui:bg-card grid min-w-0 gap-4 rounded-xl border p-4 sm:p-5"
    aria-labelledby="diagnostic-author-title"
    data-testid="renewal-diagnostic-author"
  >
    <div class="grid min-w-0 gap-2">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-base font-semibold" id="diagnostic-author-title">{$t(`${prefix}.author_title`)}</h2>
        <Badge variant={currentConfig ? 'secondary' : 'outline'}
          >{$t(`${prefix}.${currentConfig ? 'author_active' : 'author_inactive'}`)}</Badge
        >
      </div>
      <p class="ui:text-muted-foreground text-sm leading-relaxed">{$t(`${prefix}.author_description`)}</p>
    </div>
    {#if !availableSections.length}
      <p class="ui:text-muted-foreground text-sm" role="status">{$t(`${prefix}.author_no_sections`)}</p>
    {/if}
    <form
      class="grid gap-4"
      onsubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      {#each questions as question, index (question.id)}
        <fieldset class="ui:border-border grid min-w-0 gap-3 rounded-lg border p-3" disabled={busy}>
          <legend class="px-1 text-sm font-semibold">{$t(`${prefix}.author_question`, { number: index + 1 })}</legend>
          <label class="grid gap-1 text-sm">
            <span class="font-medium">{$t(`${prefix}.author_prompt`)}</span>
            <input class={inputClass} bind:value={question.text} maxlength={300} required />
          </label>
          <label class="grid gap-1 text-sm">
            <span class="font-medium">{$t(`${prefix}.author_section`)}</span>
            <select class={inputClass} bind:value={question.sectionId} required>
              <option value="">{$t(`${prefix}.author_choose_section`)}</option>
              {#each availableSections as section (section.id)}
                <option value={section.id}>{section.title}</option>
              {/each}
            </select>
          </label>
          {#each question.options as answer, answerIndex (answer.id)}
            <div class="grid min-w-0 items-end gap-2 sm:grid-cols-[1fr_auto]">
              <label class="grid min-w-0 gap-1 text-sm">
                <span class="font-medium">{$t(`${prefix}.author_option`, { number: answerIndex + 1 })}</span>
                <input class={inputClass} bind:value={answer.text} maxlength={300} required />
              </label>
              {#if question.options.length > 2}
                <Button
                  type="button"
                  variant="ghost"
                  class="min-h-11"
                  onclick={() => {
                    question.options = question.options.filter((item) => item.id !== answer.id);
                    if (question.correctOptionId === answer.id) question.correctOptionId = '';
                  }}>{$t(`${prefix}.author_remove_option`)}</Button
                >
              {/if}
            </div>
          {/each}
          <div>
            <Button
              type="button"
              variant="outline"
              class="min-h-11"
              disabled={question.options.length >= 6}
              onclick={() => question.options.push(option())}
            >
              {$t(`${prefix}.author_add_option`)}
            </Button>
          </div>
          <label class="grid gap-1 text-sm">
            <span class="font-medium">{$t(`${prefix}.author_correct`)}</span>
            <select class={inputClass} bind:value={question.correctOptionId} required>
              <option value="">{$t(`${prefix}.author_choose_correct`)}</option>
              {#each question.options as answer, answerIndex (answer.id)}
                <option value={answer.id}
                  >{answer.text || $t(`${prefix}.author_option`, { number: answerIndex + 1 })}</option
                >
              {/each}
            </select>
          </label>
          <div>
            <Button
              type="button"
              variant="ghost"
              class="min-h-11"
              onclick={() => {
                questions = questions.filter((item) => item.id !== question.id);
              }}>{$t(`${prefix}.author_remove_question`)}</Button
            >
          </div>
        </fieldset>
      {/each}
      {#if message}
        <p class="text-sm" role={message === 'author_error' || message === 'author_invalid' ? 'alert' : 'status'}>
          {$t(`${prefix}.${message}`)}
        </p>
      {/if}
      <div class="grid gap-2 sm:flex sm:flex-wrap">
        <Button
          type="button"
          variant="outline"
          class="min-h-11"
          disabled={busy || questions.length >= 12 || !availableSections.length}
          onclick={addQuestion}
          testId="renewal-diagnostic-author-add"
        >
          {$t(`${prefix}.author_add_question`)}
        </Button>
        {#if questions.length}
          <Button
            type="submit"
            class="min-h-11"
            loading={busy}
            disabled={busy || !changed}
            testId="renewal-diagnostic-author-save">{$t(`${prefix}.author_save`)}</Button
          >
        {/if}
        {#if changed}
          <Button
            type="button"
            variant="ghost"
            class="min-h-11"
            disabled={busy}
            onclick={() => {
              setConfig(currentConfig ? $state.snapshot(currentConfig) : null);
              message = null;
            }}
          >
            {$t(`${prefix}.author_cancel`)}
          </Button>
        {/if}
      </div>
    </form>
    {#if currentConfig && !confirmDisable}
      <div>
        <Button type="button" variant="ghost" class="min-h-11" disabled={busy} onclick={() => (confirmDisable = true)}
          >{$t(`${prefix}.author_disable`)}</Button
        >
      </div>
    {:else if confirmDisable}
      <div
        class="ui:border-border grid gap-2 rounded-lg border p-3"
        role="group"
        aria-label={$t(`${prefix}.author_disable`)}
      >
        <p class="text-sm">{$t(`${prefix}.author_confirm_disable`)}</p>
        <div class="grid gap-2 sm:flex">
          <Button
            type="button"
            variant="destructive"
            class="min-h-11"
            loading={busy}
            disabled={busy}
            onclick={() => void save(true)}>{$t(`${prefix}.author_disable`)}</Button
          >
          <Button
            type="button"
            variant="ghost"
            class="min-h-11"
            disabled={busy}
            onclick={() => (confirmDisable = false)}>{$t(`${prefix}.close`)}</Button
          >
        </div>
      </div>
    {/if}
  </section>
{/if}
