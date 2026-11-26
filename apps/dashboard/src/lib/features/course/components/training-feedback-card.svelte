<script lang="ts">
  import { onMount } from 'svelte';
  import { Button } from '@cio/ui/base/button';
  import { t } from '$lib/utils/functions/translations';
  import { TrainingFeedbackApi } from '../api/training-feedback.svelte';
  import ApplicationFeedbackPrompt from './application-feedback-prompt.svelte';

  let { courseId, retryPending }: { courseId: string; retryPending: boolean } = $props();
  const api = new TrainingFeedbackApi();
  const ratings = [1, 2, 3, 4, 5];

  onMount(() => {
    void api.load(courseId, retryPending);
    return () => api.cancel();
  });

  function submit(event: SubmitEvent) {
    event.preventDefault();
    void api.save(courseId);
  }
</script>

{#if api.feedback?.available}
  <section
    aria-labelledby="training-feedback-title"
    class="ui:bg-card ui:border-border mb-5 grid min-w-0 gap-4 rounded-xl border p-4 sm:p-5"
    data-testid="course-training-feedback"
  >
    <div class="space-y-1">
      <h2 id="training-feedback-title" class="text-base font-semibold">{$t('training_feedback.title')}</h2>
      <p class="ui:text-muted-foreground text-sm">{$t('training_feedback.description')}</p>
    </div>
    <form class="grid gap-5" onsubmit={submit}>
      <fieldset
        class="grid min-w-0 gap-2"
        disabled={api.isLoading}
        aria-describedby="training-feedback-usefulness-scale"
        data-testid="training-feedback-usefulness"
      >
        <legend class="mb-2 text-sm font-medium">{$t('training_feedback.usefulness')}</legend>
        <div class="grid grid-cols-5 gap-1 sm:gap-2">
          {#each ratings as rating (rating)}
            <label
              class="ui:border-input ui:has-[:checked]:border-primary ui:has-[:checked]:bg-primary/10 flex min-h-12 cursor-pointer flex-col items-center justify-center gap-1 rounded-md border p-1 text-sm"
            >
              <input
                type="radio"
                name="usefulness"
                value={rating}
                bind:group={api.usefulness}
                class="ui:accent-primary size-4"
                required
              />
              {rating}
            </label>
          {/each}
        </div>
        <div id="training-feedback-usefulness-scale" class="ui:text-muted-foreground flex justify-between gap-2 text-xs">
          <span>1 · {$t('training_feedback.usefulness_low')}</span>
          <span class="text-right">5 · {$t('training_feedback.usefulness_high')}</span>
        </div>
      </fieldset>
      <fieldset
        class="grid min-w-0 gap-2"
        disabled={api.isLoading}
        aria-describedby="training-feedback-confidence-scale"
        data-testid="training-feedback-confidence"
      >
        <legend class="mb-2 text-sm font-medium">{$t('training_feedback.confidence')}</legend>
        <div class="grid grid-cols-5 gap-1 sm:gap-2">
          {#each ratings as rating (rating)}
            <label
              class="ui:border-input ui:has-[:checked]:border-primary ui:has-[:checked]:bg-primary/10 flex min-h-12 cursor-pointer flex-col items-center justify-center gap-1 rounded-md border p-1 text-sm"
            >
              <input
                type="radio"
                name="confidence"
                value={rating}
                bind:group={api.confidence}
                class="ui:accent-primary size-4"
                required
              />
              {rating}
            </label>
          {/each}
        </div>
        <div id="training-feedback-confidence-scale" class="ui:text-muted-foreground flex justify-between gap-2 text-xs">
          <span>1 · {$t('training_feedback.confidence_low')}</span>
          <span class="text-right">5 · {$t('training_feedback.confidence_high')}</span>
        </div>
      </fieldset>
      {#if api.saveFailed}
        <p class="ui:text-destructive text-sm" role="alert">{$t('training_feedback.error')}</p>
      {/if}
      <div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p class="ui:text-muted-foreground text-sm" role="status" data-testid="training-feedback-status">
          {#if api.isLoading}
            {$t('training_feedback.saving')}
          {:else if api.isSaved}
            {$t('training_feedback.saved')}
          {/if}
        </p>
        <Button
          type="submit"
          class="min-h-11 w-full sm:w-auto"
          loading={api.isLoading}
          disabled={!api.canSave}
          testId="training-feedback-submit"
        >
          {$t('training_feedback.submit')}
        </Button>
      </div>
    </form>
    <ApplicationFeedbackPrompt {courseId} />
  </section>
{/if}
