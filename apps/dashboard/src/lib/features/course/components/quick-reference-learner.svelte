<script lang="ts">
  import { onMount } from 'svelte';
  import { Button } from '@cio/ui/base/button';
  import { t } from '$lib/utils/functions/translations';
  import { QuickReferenceApi } from '../api/quick-reference.svelte';
  import QuickReferenceCard from './quick-reference-card.svelte';

  let { courseId, focused = false }: { courseId: string; focused?: boolean } = $props();
  const api = new QuickReferenceApi();

  onMount(() => {
    void api.loadLearner(courseId);
    return () => api.cancel();
  });
</script>

{#if api.loadState === 'loading'}
  <p class="ui:text-muted-foreground mb-4 text-sm" role="status">{$t('quick_reference.loading')}</p>
{:else if api.loadState === 'error'}
  <div class="ui:border-border mb-4 flex flex-wrap items-center gap-3 rounded-xl border p-4">
    <p role="alert" class="ui:text-muted-foreground text-sm">{$t('quick_reference.load_error')}</p>
    <Button type="button" variant="outline" class="min-h-11" onclick={() => api.loadLearner(courseId)}>
      {$t('quick_reference.retry')}
    </Button>
  </div>
{:else if api.learner?.card}
  <QuickReferenceCard
    card={api.learner.card}
    review={api.learner}
    expanded={focused}
    favoriteSaved={api.learner.saved}
    favoritePending={api.favorite.pendingCourseId === courseId}
    favoriteError={api.favorite.failedCourseId === courseId}
    onToggleFavorite={() => api.toggleFavorite(courseId)}
  />
{:else if focused}
  <p class="ui:text-muted-foreground rounded-xl border border-dashed p-4 text-sm" role="status" data-testid="quick-reference-unavailable">
    {$t('quick_reference.unavailable')}
  </p>
{:else if api.loadState === 'ready'}
  <span class="sr-only" role="status" data-testid="quick-reference-empty">{$t('quick_reference.learner_empty')}</span>
{/if}
