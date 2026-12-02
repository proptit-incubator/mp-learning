<script lang="ts">
  import { untrack } from 'svelte';
  import BrainIcon from '@lucide/svelte/icons/brain';
  import CheckIcon from '@lucide/svelte/icons/check';
  import CoinsIcon from '@lucide/svelte/icons/coins';
  import SparklesIcon from '@lucide/svelte/icons/sparkles';
  import XIcon from '@lucide/svelte/icons/x';
  import { Button } from '@cio/ui/base/button';
  import * as Dialog from '@cio/ui/base/dialog';

  import { t } from '$lib/utils/functions/translations';

  import { officeApi } from '../api/office.svelte';

  interface Props {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** Called when the review closes after being finished, so the page can pick up its reward. */
    onFinished: () => void;
  }

  let { open, onOpenChange, onFinished }: Props = $props();

  const review = $derived(officeApi.review);
  const items = $derived(review?.items ?? []);
  const firstOpen = $derived(items.findIndex((item) => !item.answer));

  /** The question on screen; it stays on an answered one until the person moves on, to show the result. */
  let index = $state(0);
  let selected = $state<number[]>([]);
  let isChecking = $state(false);

  const current = $derived(items[index] ?? null);
  const correctCount = $derived(items.filter((item) => item.answer?.isCorrect).length);
  const isSummary = $derived(Boolean(review?.isCompleted) && (index >= items.length || !current?.answer));

  $effect(() => {
    if (!open) return;

    untrack(() => {
      index = firstOpen === -1 ? items.length : firstOpen;
      selected = [];
    });
  });

  function toggle(optionId: number) {
    if (!current || current.answer) return;

    if (!current.isMultiple) {
      selected = [optionId];

      return;
    }

    selected = selected.includes(optionId) ? selected.filter((id) => id !== optionId) : [...selected, optionId];
  }

  async function check() {
    if (!current || !selected.length) return;

    isChecking = true;
    await officeApi.answerReview(current.key, selected);
    isChecking = false;
  }

  function next() {
    selected = [];
    index += 1;
  }

  function close() {
    onOpenChange(false);
    if (review?.isCompleted) onFinished();
  }

  function optionState(optionId: number): 'right' | 'wrong' | 'chosen' | null {
    const answer = current?.answer;
    if (!answer) return selected.includes(optionId) ? 'chosen' : null;
    if (answer.correctOptionIds.includes(optionId)) return 'right';

    return answer.optionIds.includes(optionId) ? 'wrong' : null;
  }
</script>

<Dialog.Root {open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
  <Dialog.Content class="sm:max-w-lg" data-testid="office-review">
    <Dialog.Header>
      <Dialog.Title>{$t('office.review.title')}</Dialog.Title>
      <Dialog.Description>
        {#if items.length && !isSummary}
          {$t('office.review.progress', { current: Math.min(index + 1, items.length), total: items.length })}
          {#if current?.source}· {current.source}{/if}
        {:else}
          {$t('office.review.description')}
        {/if}
      </Dialog.Description>
    </Dialog.Header>

    {#if !review}
      <p class="ui:text-muted-foreground py-6 text-center text-sm">{$t('office.review.loading')}</p>
    {:else if !items.length}
      <p class="ui:text-muted-foreground py-6 text-center text-sm">{$t('office.review.empty')}</p>
    {:else if isSummary}
      <div class="flex flex-col items-center gap-3 py-4 text-center" data-testid="office-review-summary">
        <span
          class="flex size-16 items-center justify-center rounded-full text-white {correctCount === items.length
            ? 'bg-emerald-500'
            : 'bg-violet-500'}"
        >
          {#if correctCount === items.length}
            <CheckIcon class="custom size-8" aria-hidden="true" />
          {:else}
            <BrainIcon class="custom size-8" aria-hidden="true" />
          {/if}
        </span>
        <p class="ui:text-foreground text-lg font-semibold">
          {$t('office.review.score', { correct: correctCount, total: items.length })}
        </p>
        <p
          class="flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-sm font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-200"
        >
          <CoinsIcon class="custom size-4" aria-hidden="true" />
          {$t('office.review.reward', { xp: review.reward.xp, coin: review.reward.coin })}
        </p>
        <p class="ui:text-muted-foreground max-w-sm text-sm">
          {$t(correctCount === items.length ? 'office.review.all_right' : 'office.review.some_wrong')}
        </p>
      </div>
    {:else if current}
      <div class="space-y-3">
        <p class="ui:text-foreground text-base font-semibold" data-testid="office-review-question">{current.title}</p>
        {#if current.isAiWritten}
          <p class="ui:text-muted-foreground flex items-center gap-1 text-xs" data-testid="office-review-ai">
            <SparklesIcon class="custom size-3.5" aria-hidden="true" />
            {$t('office.review.ai_written', { lesson: current.source })}
          </p>
        {/if}
        {#if current.isMultiple && !current.answer}
          <p class="ui:text-muted-foreground text-xs">{$t('office.review.pick_all')}</p>
        {/if}
        <ul class="space-y-2" role={current.isMultiple ? 'group' : 'radiogroup'}>
          {#each current.options as option (option.id)}
            {@const state = optionState(option.id)}
            <li>
              <button
                type="button"
                class="office-review-option"
                class:is-chosen={state === 'chosen'}
                class:is-right={state === 'right'}
                class:is-wrong={state === 'wrong'}
                role={current.isMultiple ? 'checkbox' : 'radio'}
                aria-checked={selected.includes(option.id) || Boolean(current.answer?.optionIds.includes(option.id))}
                disabled={Boolean(current.answer)}
                data-testid="office-review-option"
                onclick={() => toggle(option.id)}
              >
                <span class="flex-1 text-left">{option.label}</span>
                {#if state === 'right'}
                  <CheckIcon class="custom size-4 flex-none" aria-hidden="true" />
                {:else if state === 'wrong'}
                  <XIcon class="custom size-4 flex-none" aria-hidden="true" />
                {/if}
              </button>
            </li>
          {/each}
        </ul>
        {#if current.answer}
          <p
            class="rounded-xl px-3 py-2 text-sm font-medium {current.answer.isCorrect
              ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
              : 'bg-rose-50 text-rose-800 dark:bg-rose-950 dark:text-rose-200'}"
            role="status"
            data-testid="office-review-result"
            data-correct={current.answer.isCorrect}
          >
            {$t(current.answer.isCorrect ? 'office.review.right' : 'office.review.wrong')}
          </p>
        {/if}
      </div>
    {/if}

    <Dialog.Footer>
      {#if isSummary || !items.length || !review}
        <Button size="sm" testId="office-review-close" onclick={close}>{$t('office.common.close')}</Button>
      {:else if current?.answer}
        <Button size="sm" testId="office-review-next" onclick={next}>
          {index + 1 < items.length ? $t('office.review.next') : $t('office.review.finish')}
        </Button>
      {:else}
        <Button size="sm" disabled={!selected.length} loading={isChecking} testId="office-review-check" onclick={check}>
          {$t('office.review.check')}
        </Button>
      {/if}
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>

<style>
  .office-review-option {
    display: flex;
    width: 100%;
    align-items: center;
    gap: 0.5rem;
    border-radius: 0.9rem;
    border: 1.5px solid var(--border, #e5e7eb);
    padding: 0.7rem 0.9rem;
    font-size: 0.9rem;
    color: var(--foreground, #161e38);
    transition:
      border-color 140ms ease,
      background-color 140ms ease;
  }

  .office-review-option:not(:disabled):hover {
    border-color: var(--brand-blue, #1859f1);
  }

  .office-review-option.is-chosen {
    border-color: var(--brand-blue, #1859f1);
    background: color-mix(in srgb, var(--brand-blue, #1859f1) 8%, transparent);
  }

  .office-review-option.is-right {
    border-color: #10b981;
    background: color-mix(in srgb, #10b981 12%, transparent);
  }

  .office-review-option.is-wrong {
    border-color: #f43f5e;
    background: color-mix(in srgb, #f43f5e 10%, transparent);
  }
</style>
