<script lang="ts">
  import { tick } from 'svelte';
  import { Badge } from '@cio/ui/base/badge';
  import { Button } from '@cio/ui/base/button';
  import ClipboardCheckIcon from '@lucide/svelte/icons/clipboard-check';
  import { classroomio } from '$lib/utils/services/api';
  import { ApiError } from '$lib/utils/services/api/types';
  import { t } from '$lib/utils/functions/translations';

  type Question = { id: string; sectionId: string; text: string; options: { id: string; text: string }[] };
  type Recommendation = { sectionId: string; recommendation: 'review' | 'mastered'; reason: string };
  type Diagnostic =
    | { status: 'unavailable' }
    | { status: 'ready'; revision: string; questions: Question[] }
    | { status: 'submitted'; revision: string; recommendations: Recommendation[] };

  let { courseId, sections }: { courseId: string; sections: { id: string; title: string }[] } = $props();
  const endpoint = classroomio.course[':courseId'].recertification.diagnostic;
  let diagnostic = $state<Diagnostic | null>(null);
  let answers = $state<Record<string, string>>({});
  let expanded = $state(false);
  let saving = $state(false);
  let issue = $state<'load' | 'submit_error' | 'changed' | null>(null);
  let firstQuestion = $state<HTMLElement | null>(null);
  let resultHeading = $state<HTMLElement | null>(null);
  let refresh = $state(0);
  let requestVersion = 0;
  let sectionNames = $derived(new Map(sections.map((section) => [section.id, section.title])));
  let visibleRecommendations = $derived(
    diagnostic?.status === 'submitted'
      ? diagnostic.recommendations.filter((item) => sectionNames.has(item.sectionId))
      : []
  );
  let answersCount = $derived(
    diagnostic?.status === 'ready' ? diagnostic.questions.filter((question) => answers[question.id]).length : 0
  );

  $effect(() => {
    const id = courseId;
    void refresh;
    const version = ++requestVersion;
    const controller = new AbortController();
    diagnostic = null;
    answers = {};
    expanded = false;
    saving = false;
    issue = null;
    void load(id, version, controller.signal);
    return () => {
      controller.abort();
      requestVersion++;
    };
  });

  async function load(id: string, version: number, signal: AbortSignal) {
    try {
      const response = await endpoint.$get({ param: { courseId: id } }, { init: { signal } });
      const result = await response.json();
      if (signal.aborted || version !== requestVersion) return;
      if (result.success) diagnostic = result.data;
      else issue = 'load';
    } catch (error) {
      if (signal.aborted || version !== requestVersion) return;
      if (error instanceof ApiError && error.status === 404) diagnostic = { status: 'unavailable' };
      else issue = 'load';
    }
  }

  async function expand() {
    expanded = true;
    issue = null;
    await tick();
    firstQuestion?.focus();
  }

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    const current = diagnostic;
    if (current?.status !== 'ready' || saving || answersCount !== current.questions.length) return;
    const version = requestVersion;
    saving = true;
    issue = null;
    try {
      const response = await endpoint.$post({
        param: { courseId },
        json: {
          revision: current.revision,
          answers: current.questions.map((question) => ({ questionId: question.id, optionId: answers[question.id]! }))
        }
      });
      const result = await response.json();
      if (version !== requestVersion) return;
      if (result.success) {
        diagnostic = result.data;
        answers = {};
        expanded = false;
        await tick();
        resultHeading?.focus();
      } else issue = 'submit_error';
    } catch (error) {
      if (version !== requestVersion) return;
      issue = error instanceof ApiError && error.status === 409 ? 'changed' : 'submit_error';
    } finally {
      if (version === requestVersion) saving = false;
    }
  }
</script>

{#if diagnostic?.status === 'ready' || diagnostic?.status === 'submitted' || issue === 'load'}
  <section
    class="ui:border-border ui:bg-card mb-5 grid min-w-0 gap-4 rounded-xl border p-4 shadow-sm sm:p-5"
    aria-labelledby="renewal-diagnostic-title"
    data-testid="renewal-diagnostic"
  >
    <div class="flex items-start gap-3">
      <span class="ui:bg-primary/10 ui:text-primary grid size-10 shrink-0 place-items-center rounded-full">
        <ClipboardCheckIcon class="size-5" aria-hidden="true" />
      </span>
      <div class="min-w-0 space-y-1">
        <div class="flex flex-wrap items-center gap-2">
          <h2 id="renewal-diagnostic-title" class="text-base font-semibold">
            {$t('enrollment.renewal_diagnostic.title')}
          </h2>
          <Badge variant="outline">{$t('enrollment.renewal_diagnostic.optional')}</Badge>
        </div>
        <p class="ui:text-muted-foreground text-sm leading-relaxed">
          {$t('enrollment.renewal_diagnostic.description')}
        </p>
      </div>
    </div>

    {#if issue === 'load'}
      <p class="ui:text-muted-foreground text-sm" role="status">{$t('enrollment.renewal_diagnostic.load_error')}</p>
      <div>
        <Button type="button" variant="outline" class="min-h-11" onclick={() => (refresh += 1)}
          >{$t('enrollment.renewal_diagnostic.retry')}</Button
        >
      </div>
    {:else if diagnostic?.status === 'ready' && !expanded}
      <div class="grid gap-2 sm:flex">
        <Button type="button" variant="outline" class="min-h-11" onclick={expand} testId="renewal-diagnostic-open">
          {$t('enrollment.renewal_diagnostic.begin')}
        </Button>
        <Button href={`/courses/${courseId}/lessons?next=true`} variant="ghost" class="min-h-11">
          {$t('enrollment.renewal_diagnostic.continue')}
        </Button>
      </div>
    {:else if diagnostic?.status === 'ready'}
      <form class="grid min-w-0 gap-4" onsubmit={submit}>
        <p bind:this={firstQuestion} tabindex="-1" class="ui:text-muted-foreground text-sm" aria-live="polite">
          {$t('enrollment.renewal_diagnostic.answer_count', {
            answered: answersCount,
            total: diagnostic.questions.length
          })}
        </p>
        {#each diagnostic.questions as question, index (question.id)}
          <fieldset class="ui:border-border min-w-0 space-y-2 rounded-lg border px-3 pb-3" disabled={saving}>
            <legend class="max-w-full px-1 text-sm font-semibold break-words">{index + 1}. {question.text}</legend>
            {#each question.options as option (option.id)}
              <label
                class="ui:border-border ui:has-checked:border-primary ui:has-checked:bg-primary/5 flex min-h-11 min-w-0 cursor-pointer items-center gap-2 rounded-md border px-3 py-2"
              >
                <input
                  type="radio"
                  name={`renewal-${question.id}`}
                  class="ui:accent-primary size-4 shrink-0"
                  value={option.id}
                  checked={answers[question.id] === option.id}
                  onchange={() => (answers[question.id] = option.id)}
                />
                <span class="min-w-0 text-sm break-words">{option.text}</span>
              </label>
            {/each}
          </fieldset>
        {/each}
        {#if issue === 'changed' || issue === 'submit_error'}
          <p class="ui:text-destructive text-sm" role="alert">{$t(`enrollment.renewal_diagnostic.${issue}`)}</p>
        {/if}
        <div class="grid gap-2 sm:flex">
          {#if issue === 'changed'}
            <Button type="button" class="min-h-11" onclick={() => (refresh += 1)}
              >{$t('enrollment.renewal_diagnostic.retry')}</Button
            >
          {:else}
            <Button
              type="submit"
              class="min-h-11"
              loading={saving}
              disabled={saving || answersCount !== diagnostic.questions.length}
              testId="renewal-diagnostic-submit"
            >
              {$t('enrollment.renewal_diagnostic.submit')}
            </Button>
          {/if}
          <Button
            type="button"
            variant="ghost"
            class="min-h-11"
            disabled={saving}
            onclick={() => {
              expanded = false;
              issue = null;
            }}
          >
            {$t('enrollment.renewal_diagnostic.close')}
          </Button>
        </div>
      </form>
    {:else if diagnostic?.status === 'submitted'}
      <div class="min-w-0 space-y-3" data-testid="renewal-diagnostic-results">
        <h3 bind:this={resultHeading} tabindex="-1" class="text-sm font-semibold">
          {$t('enrollment.renewal_diagnostic.result_title')}
        </h3>
        <ul class="ui:divide-border divide-y">
          {#each visibleRecommendations as item (item.sectionId)}
            <li class="flex min-w-0 flex-wrap items-center justify-between gap-2 py-2">
              <span class="min-w-0 text-sm break-words">{sectionNames.get(item.sectionId)}</span>
              <Badge variant={item.reason === 'mandatory' ? 'outline' : 'secondary'}>
                {$t(`enrollment.renewal_diagnostic.${item.reason === 'mandatory' ? 'mandatory' : item.recommendation}`)}
              </Badge>
            </li>
          {/each}
        </ul>
        <Button href={`/courses/${courseId}/lessons?next=true`} class="min-h-11 w-full sm:w-auto">
          {$t('enrollment.renewal_diagnostic.continue')}
        </Button>
      </div>
    {/if}
  </section>
{/if}
