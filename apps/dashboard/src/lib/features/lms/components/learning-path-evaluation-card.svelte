<script lang="ts">
  import { Badge } from '@cio/ui/base/badge';
  import { Button } from '@cio/ui/base/button';
  import { t } from '$lib/utils/functions/translations';
  import { getIntlLocale } from '$lib/utils/functions/intl-locale';
  import { classroomio } from '$lib/utils/services/api';

  type Phase = 'after_learning' | 'on_the_job';
  type Option = { phase: Phase; availableAt: string; submitted: boolean; available: boolean };
  type Answer = number | 'noOpportunity';
  let { pathId, cycle, phases }: { pathId: string; cycle: string; phases: Option[] } = $props();
  const questions = {
    after_learning: 'learning_paths.evaluation.question_learning',
    on_the_job: 'learning_paths.evaluation.question_work'
  } as const;
  const values = [1, 2, 3, 4, 5];
  let answers = $state<Partial<Record<Phase, Answer>>>({});
  let sent = $state<Partial<Record<Phase, boolean>>>({});
  let submitting = $state<Phase | null>(null);
  let failed = $state<Phase | null>(null);

  async function send(event: SubmitEvent, phase: Phase) {
    event.preventDefault();
    const answer = answers[phase];
    if (submitting || answer === undefined || sent[phase]) return;
    if (answer === 'noOpportunity' && phase !== 'on_the_job') return;

    submitting = phase;
    failed = null;
    try {
      const response = await classroomio['learning-paths'][':pathId'].evaluation.$post({
        param: { pathId },
        json:
          answer === 'noOpportunity'
            ? { phase: 'on_the_job', cycle, noOpportunity: true }
            : { phase, cycle, score: answer }
      });
      if (response.ok) sent[phase] = true;
      else failed = phase;
    } catch {
      failed = phase;
    } finally {
      submitting = null;
    }
  }

  function dateLabel(value: string) {
    return new Intl.DateTimeFormat(getIntlLocale(), { dateStyle: 'medium' }).format(new Date(value));
  }
</script>

<section class="ui:bg-muted/25 min-w-0 space-y-3 rounded-lg border p-3" data-testid="learning-path-evaluation">
  <header>
    <h4 class="text-sm font-semibold">{$t('learning_paths.evaluation.title')}</h4>
    <p class="ui:text-muted-foreground mt-1 text-xs">{$t('learning_paths.evaluation.voluntary')}</p>
  </header>
  <div class="grid gap-2 sm:grid-cols-2">
    {#each phases as option (option.phase)}
      <div class="ui:bg-card min-w-0 rounded-lg border p-3" data-testid={'learning-path-survey-' + option.phase}>
        {#if option.submitted || sent[option.phase]}
          <p class="text-sm font-medium">{$t(questions[option.phase])}</p>
          <p role="status" class="mt-2">
            <Badge variant="success">{$t('learning_paths.evaluation.submitted')}</Badge>
          </p>
        {:else if option.available}
          <form class="grid gap-2" onsubmit={(event) => send(event, option.phase)}>
            <fieldset class="min-w-0">
              <legend class="text-sm font-medium">{$t(questions[option.phase])}</legend>
              <div class="mt-2 flex flex-wrap gap-1.5">
                {#each values as score (score)}
                  <label class="relative block cursor-pointer">
                    <input
                      type="radio"
                      name={pathId + '-' + option.phase}
                      value={score}
                      checked={answers[option.phase] === score}
                      onchange={() => (answers[option.phase] = score)}
                      class="peer sr-only"
                      disabled={submitting !== null}
                    />
                    <span
                      class="ui:peer-checked:bg-primary ui:peer-checked:text-primary-foreground ui:peer-focus-visible:ring-ring
                      flex size-10 items-center justify-center rounded-lg border text-sm font-medium peer-focus-visible:ring-2"
                      >{score}</span
                    >
                  </label>
                {/each}
              </div>
              <p class="ui:text-muted-foreground mt-2 text-xs">{$t('learning_paths.evaluation.scale')}</p>
              {#if option.phase === 'on_the_job'}
                <label class="mt-3 flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm">
                  <input
                    type="radio"
                    name={pathId + '-' + option.phase}
                    value="noOpportunity"
                    checked={answers[option.phase] === 'noOpportunity'}
                    onchange={() => (answers[option.phase] = 'noOpportunity')}
                    disabled={submitting !== null}
                    data-testid="learning-path-survey-no-opportunity"
                  />
                  <span>{$t('learning_paths.evaluation.no_opportunity')}</span>
                </label>
              {/if}
            </fieldset>
            <div>
              <Button
                type="submit"
                size="sm"
                class="min-h-10"
                disabled={answers[option.phase] === undefined || submitting !== null}
                loading={submitting === option.phase}
                testId={'learning-path-survey-submit-' + option.phase}
              >
                {$t('learning_paths.evaluation.send')}
              </Button>
            </div>
            {#if failed === option.phase}
              <p role="alert" class="ui:text-danger-foreground text-sm">{$t('learning_paths.evaluation.error')}</p>
            {/if}
          </form>
        {:else}
          <p class="text-sm font-medium">{$t(questions[option.phase])}</p>
          <p class="ui:text-muted-foreground mt-2 text-xs">
            {$t('learning_paths.evaluation.opens', { date: dateLabel(option.availableAt) })}
          </p>
        {/if}
      </div>
    {/each}
  </div>
</section>
