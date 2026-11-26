<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { Button } from '@cio/ui/base/button';
  import { Input } from '@cio/ui/base/input';
  import { Textarea } from '@cio/ui/base/textarea';
  import * as Field from '@cio/ui/base/field';
  import { SettingsCard, UnsavedChanges } from '$features/ui';
  import { t } from '$lib/utils/functions/translations';
  import { QuickReferenceApi } from '../api/quick-reference.svelte';
  import QuickReferenceCard from './quick-reference-card.svelte';
  import QuickReferenceChangeReview from './quick-reference-change-review.svelte';

  let { courseId }: { courseId: string } = $props();
  const api = new QuickReferenceApi();
  let expandPublished = $state(false);
  const publicationChanges = $derived(api.publicationChanges);

  onMount(() => {
    const hash = window.location.hash;
    void api.loadAuthor(courseId).then(async () => {
      if (hash !== '#quick-reference' || window.location.hash !== hash) return;

      expandPublished = !!api.author?.published;
      await tick();
      if (window.location.hash === hash) document.getElementById('quick-reference')?.scrollIntoView({ block: 'start' });
    });
    return () => api.cancel();
  });
</script>

{#if api.loadState !== 'hidden'}
  <SettingsCard id="quick-reference" title={$t('quick_reference.title')} description={$t('quick_reference.description')}>
    {#if api.loadState === 'loading'}
      <p role="status" class="ui:text-muted-foreground text-sm">{$t('quick_reference.loading')}</p>
    {:else if api.loadState === 'error'}
      <p role="alert" class="ui:text-destructive mb-3 text-sm">{$t('quick_reference.load_error')}</p>
      <Button type="button" variant="outline" class="min-h-11" onclick={() => api.loadAuthor(courseId)}>
        {$t('quick_reference.retry')}
      </Button>
    {:else if api.author}
      <UnsavedChanges hasUnsavedChanges={api.dirty} />
      <div class="grid min-w-0 gap-4" data-testid="quick-reference-author">
        <p class="ui:text-muted-foreground text-sm" role="status" data-testid="quick-reference-publication-status">
          {#if api.author.published}
            {$t('quick_reference.status_published')}
            {#if publicationChanges || ((!api.valid || api.reviewStale) && (api.draftDiffersFromPublished || api.dirty))}
              {$t('quick_reference.status_draft_differs')}
            {/if}
          {:else if api.author.draft}
            {$t('quick_reference.status_draft')}
          {:else}
            {$t('quick_reference.status_empty')}
          {/if}
        </p>
        {#if api.author.published}
          {#if api.reviewStale}
            <div class="ui:bg-muted grid gap-2 rounded-lg p-3 text-sm">
              <p role="alert" data-testid="quick-reference-review-stale">{$t('quick_reference.review_stale')}</p>
              {#if api.message === 'review_refresh_error'}
                <p role="alert">{$t('quick_reference.review_refresh_error')}</p>
              {/if}
              <div>
                <Button
                  type="button"
                  variant="outline"
                  class="min-h-11"
                  disabled={api.isLoading}
                  testId="quick-reference-review-refresh"
                  onclick={() => api.loadAuthor(courseId)}
                >
                  {$t('quick_reference.review_refresh')}
                </Button>
              </div>
            </div>
          {/if}
          <QuickReferenceCard
            card={api.author.published}
            review={api.author}
            courseTitle={$t('quick_reference.current_published')}
            showReviewDetails
            expanded={expandPublished}
            testId="quick-reference-published-preview"
          >
            <div class="ui:border-border grid min-w-0 gap-3 border-t pt-4">
              <p class="text-sm font-medium">{$t('quick_reference.review_heading')}</p>
              <p class="ui:text-muted-foreground text-sm">{$t('quick_reference.review_hint')}</p>
              <Field.Field>
                <Field.Label for="quick-reference-review-date">{$t('quick_reference.review_date_label')}</Field.Label>
                <Input
                  id="quick-reference-review-date"
                  type="date"
                  class="min-h-11"
                  bind:value={api.reviewDueDate}
                  disabled={api.isLoading || api.reviewStale}
                />
                <Field.Description>{$t('quick_reference.review_date_hint')}</Field.Description>
              </Field.Field>
              <div class="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  class="min-h-11"
                  disabled={!api.canReview}
                  testId="quick-reference-mark-reviewed"
                  onclick={() => api.update(courseId, 'review')}
                >
                  {$t('quick_reference.mark_reviewed')}
                </Button>
                {#if api.reviewDueDate}
                  <Button
                    type="button"
                    variant="outline"
                    class="min-h-11"
                    disabled={api.isLoading || api.reviewStale}
                    onclick={() => (api.reviewDueDate = '')}
                  >
                    {$t('quick_reference.clear_review_date')}
                  </Button>
                {/if}
              </div>
              {#if api.message === 'reviewed'}
                <p role="status" class="ui:text-muted-foreground text-sm">{$t('quick_reference.reviewed')}</p>
              {:else if api.message === 'review_error'}
                <p role="alert" class="ui:text-destructive text-sm">{$t('quick_reference.review_error')}</p>
              {/if}
              {#if api.isLoading}
                <p role="status" class="ui:text-muted-foreground text-sm">{$t('quick_reference.saving')}</p>
              {/if}
            </div>
          </QuickReferenceCard>
        {/if}
        <div class="grid gap-1">
          <h3 class="text-sm font-semibold">{$t('quick_reference.draft_heading')}</h3>
          <p class="ui:text-muted-foreground text-sm">{$t('quick_reference.draft_hint')}</p>
        </div>
        <Field.Group>
          <Field.Field>
            <Field.Label for="quick-reference-title" required>{$t('quick_reference.card_title')}</Field.Label>
            <Input id="quick-reference-title" bind:value={api.form.title} maxlength={100} disabled={api.isLoading} required />
          </Field.Field>
          <Field.Field>
            <Field.Label for="quick-reference-context">{$t('quick_reference.context')}</Field.Label>
            <Textarea
              id="quick-reference-context"
              bind:value={api.form.context}
              maxlength={240}
              rows={2}
              disabled={api.isLoading}
            />
          </Field.Field>
          <Field.Set>
            <Field.Legend>{$t('quick_reference.steps')}</Field.Legend>
            <Field.Description>{$t('quick_reference.steps_hint')}</Field.Description>
            <Field.Group>
              {#each api.form.steps as _, index (index)}
                <Field.Field>
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <Field.Label for={`quick-reference-step-${index}`} required>
                      {$t('quick_reference.step', { number: index + 1 })}
                    </Field.Label>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={api.isLoading || api.form.steps.length === 1}
                      onclick={() => api.removeStep(index)}
                    >
                      {$t('quick_reference.remove_step', { number: index + 1 })}
                    </Button>
                  </div>
                  <Textarea
                    id={`quick-reference-step-${index}`}
                    bind:value={api.form.steps[index]}
                    maxlength={250}
                    rows={2}
                    disabled={api.isLoading}
                    required
                  />
                </Field.Field>
              {/each}
              <div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={api.isLoading || api.form.steps.length >= 8}
                  onclick={() => api.addStep()}
                >
                  {$t('quick_reference.add_step')}
                </Button>
              </div>
            </Field.Group>
          </Field.Set>
          <Field.Field>
            <Field.Label for="quick-reference-draft-review-date">{$t('quick_reference.draft_review_date_label')}</Field.Label>
            <Input
              id="quick-reference-draft-review-date"
              type="date"
              class="min-h-11"
              bind:value={api.draftReviewDueDate}
              disabled={api.isLoading}
            />
            <Field.Description>{$t('quick_reference.draft_review_date_hint')}</Field.Description>
            {#if api.draftReviewDueDate}
              <div>
                <Button
                  type="button"
                  variant="outline"
                  class="min-h-11"
                  disabled={api.isLoading}
                  onclick={() => (api.draftReviewDueDate = '')}
                >
                  {$t('quick_reference.clear_review_date')}
                </Button>
              </div>
            {/if}
          </Field.Field>
        </Field.Group>
        {#if publicationChanges}
          <QuickReferenceChangeReview changes={publicationChanges} />
        {/if}
        {#if !api.valid && api.dirty}
          <p class="ui:text-muted-foreground text-sm" role="status">{$t('quick_reference.invalid')}</p>
        {/if}
        {#if api.message === 'save_error' || api.message === 'invalid'}
          <p class="ui:text-destructive text-sm" role="alert">{$t(`quick_reference.${api.message}`)}</p>
        {:else if api.message === 'saved' || api.message === 'published' || api.message === 'unpublished'}
          <p class="ui:text-muted-foreground text-sm" role="status">{$t(`quick_reference.${api.message}`)}</p>
        {/if}
        <p class="ui:text-muted-foreground text-sm">{$t('quick_reference.publish_hint')}</p>
        <div class="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="secondary"
            class="min-h-11"
            disabled={api.isLoading || api.reviewStale || !api.valid || !api.dirty}
            testId="quick-reference-save"
            onclick={() => api.update(courseId, 'save')}
          >
            {$t('quick_reference.save_draft')}
          </Button>
          <Button
            type="button"
            class="min-h-11"
            disabled={!api.canPublish}
            testId="quick-reference-publish"
            onclick={() => api.update(courseId, 'publish')}
          >
            {$t('quick_reference.publish')}
          </Button>
          {#if api.author.published}
            <Button
              type="button"
              variant="outline"
              class="min-h-11"
              disabled={api.isLoading || api.reviewStale}
              testId="quick-reference-unpublish"
              onclick={() => api.update(courseId, 'unpublish')}
            >
              {$t('quick_reference.unpublish')}
            </Button>
          {/if}
          {#if api.dirty}
            <Button type="button" variant="outline" class="min-h-11" disabled={api.isLoading} onclick={() => api.resetForm()}>
              {$t('quick_reference.discard')}
            </Button>
          {/if}
        </div>
        {#if api.isLoading}
          <p role="status" class="ui:text-muted-foreground text-sm">{$t('quick_reference.saving')}</p>
        {/if}
      </div>
    {/if}
  </SettingsCard>
{/if}
