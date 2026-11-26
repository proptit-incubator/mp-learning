<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { page } from '$app/state';
  import { Button } from '@cio/ui/base/button';
  import { Label } from '@cio/ui/base/label';
  import * as RadioGroup from '@cio/ui/base/radio-group';
  import { t } from '$lib/utils/functions/translations';
  import { ApplicationFeedbackApi, applicationFrequencyChoices } from '../api/application-feedback.svelte';
  import { APPLICATION_FEEDBACK_HASH } from '../utils/student-course-navigation';

  let { courseId }: { courseId: string } = $props();
  let expanded = $state(false);
  let openedFromLink = false;
  let question: HTMLParagraphElement;
  const api = new ApplicationFeedbackApi();

  onMount(() => {
    void api.load(courseId);
    return () => api.cancel();
  });

  $effect(() => {
    if (
      openedFromLink ||
      page.url.hash !== APPLICATION_FEEDBACK_HASH ||
      !api.feedback?.completionId ||
      api.feedback.frequency !== null
    ) return;

    openedFromLink = true;
    void open();
  });

  function submit(event: SubmitEvent) {
    event.preventDefault();
    void api.save(courseId);
  }

  async function open() {
    expanded = true;
    await tick();
    question?.focus();
  }
</script>

{#if api.feedback?.completionId}
  <section
    id="application-feedback"
    aria-labelledby="application-feedback-title"
    class="ui:border-border grid min-w-0 gap-3 border-t pt-4"
    data-testid="course-application-feedback"
  >
    <div class="space-y-1">
      <h3 id="application-feedback-title" class="text-sm font-semibold">{$t('application_feedback.title')}</h3>
      {#if api.feedback.frequency !== null}
        <p role="status" class="ui:text-muted-foreground text-sm" data-testid="application-feedback-saved">
          {$t('application_feedback.saved')}
        </p>
      {:else}
        <p class="ui:text-muted-foreground text-sm">{$t('application_feedback.description')}</p>
      {/if}
    </div>
    {#if api.feedback.frequency === null}
      {#if expanded}
        <form class="grid gap-3" onsubmit={submit}>
          <p id="application-feedback-question" bind:this={question} tabindex="-1" class="text-sm font-medium">
            {$t('application_feedback.question')}
          </p>
          <RadioGroup.Root
            bind:value={api.selected}
            aria-labelledby="application-feedback-question"
            disabled={api.isLoading}
          >
            {#each applicationFrequencyChoices as frequency (frequency)}
              <div
                class="ui:border-input flex min-h-11 items-center gap-3 rounded-md border px-3 py-2"
                class:mt-2={frequency === 0}
              >
                <RadioGroup.Item
                  id={`application-frequency-${frequency}`}
                  value={String(frequency)}
                  aria-labelledby={`application-frequency-label-${frequency}`}
                  data-testid={`application-frequency-${frequency}`}
                />
                <Label id={`application-frequency-label-${frequency}`} for={`application-frequency-${frequency}`} class="flex-1 cursor-pointer leading-relaxed">
                  {$t(`application_feedback.choices.${frequency}`)}
                </Label>
              </div>
            {/each}
          </RadioGroup.Root>
          {#if api.saveFailed}
            <p class="ui:text-destructive text-sm" role="alert">{$t('application_feedback.error')}</p>
          {/if}
          <Button
            type="submit"
            class="min-h-11 w-full sm:w-fit sm:justify-self-end"
            disabled={!api.canSave}
            loading={api.isLoading}
            testId="application-feedback-submit"
          >
            {$t('application_feedback.submit')}
          </Button>
        </form>
      {:else}
        <Button variant="outline" class="min-h-11 w-full sm:w-fit" onclick={open} testId="application-feedback-open">
          {$t('application_feedback.open')}
        </Button>
      {/if}
    {/if}
  </section>
{/if}
