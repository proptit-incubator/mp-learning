<script lang="ts">
  import { locale, supportedLocale, t } from '$lib/utils/functions/translations';
  import type { getQuickReferenceChanges } from '../utils/quick-reference-changes';

  let { changes }: { changes: NonNullable<ReturnType<typeof getQuickReferenceChanges>> } = $props();

  const dateFormatter = $derived(
    new Intl.DateTimeFormat(supportedLocale($locale), { dateStyle: 'medium', timeZone: 'UTC' })
  );

  function formatReviewDate(date: string) {
    return date ? dateFormatter.format(new Date(`${date}T00:00:00Z`)) : $t('quick_reference.review_unscheduled');
  }
</script>

{#snippet side(label: string, text: string, numbers: number[])}
  <div class="min-w-0">
    <dt class="ui:text-muted-foreground text-xs font-medium">{label}</dt>
    <dd class="mt-1 min-w-0">
      {#if numbers.length}
        <span class="ui:text-muted-foreground mb-1 block text-xs">
          {$t('quick_reference.change_step_numbers', { numbers: numbers.join(', ') })}
        </span>
      {/if}
      <span class="block break-words whitespace-pre-wrap">{text || $t('quick_reference.change_empty')}</span>
    </dd>
  </div>
{/snippet}

<details class="ui:border-border ui:bg-card min-w-0 rounded-lg border px-3" data-testid="quick-reference-change-review">
  <summary
    class="ui:focus-visible:ring-ring min-h-11 cursor-pointer rounded-md py-3 text-sm font-semibold break-words focus-visible:ring-2 focus-visible:outline-none"
  >
    {$t('quick_reference.change_review')}
  </summary>
  <div class="grid min-w-0 gap-3 pb-3 text-sm">
    <p class="ui:text-muted-foreground text-xs">{$t('quick_reference.change_review_hint')}</p>
    {#each changes.fields as field (field.field)}
      <div class="ui:border-border grid min-w-0 gap-2 border-t pt-3" data-testid={`quick-reference-change-${field.field}`}>
        <h4 class="font-medium">{$t(`quick_reference.change_field_${field.field}`)}</h4>
        <dl class="grid min-w-0 gap-2 sm:grid-cols-2">
          {@render side(
            $t('quick_reference.current_published'),
            field.field === 'review-date' ? formatReviewDate(field.before) : field.before,
            []
          )}
          {@render side(
            $t('quick_reference.change_proposed'),
            field.field === 'review-date' ? formatReviewDate(field.after) : field.after,
            []
          )}
        </dl>
      </div>
    {/each}
    {#each changes.steps as step, index (index)}
      <div class="ui:border-border grid min-w-0 gap-2 border-t pt-3" data-testid={`quick-reference-change-step-${step.kind}`}>
        <h4 class="font-medium">{$t(`quick_reference.change_step_${step.kind}`, { count: step.count })}</h4>
        <dl class="grid min-w-0 gap-2 sm:grid-cols-2">
          {@render side($t('quick_reference.current_published'), step.before.text, step.before.numbers)}
          {@render side($t('quick_reference.change_proposed'), step.after.text, step.after.numbers)}
        </dl>
      </div>
    {/each}
    {#if changes.reordered.length}
      <div class="ui:border-border grid min-w-0 gap-2 border-t pt-3" data-testid="quick-reference-change-reordered">
        <h4 class="font-medium">{$t('quick_reference.change_reordered')}</h4>
        <ul class="grid min-w-0 gap-2">
          {#each changes.reordered as step (step.text)}
            <li class="ui:bg-muted grid min-w-0 gap-1 rounded-md p-2">
              <p class="min-w-0 break-words whitespace-pre-wrap">{step.text}</p>
              <p class="ui:text-muted-foreground text-xs">
                {$t('quick_reference.change_order_positions', { before: step.before.join(', '), after: step.after.join(', ') })}
              </p>
            </li>
          {/each}
        </ul>
      </div>
    {/if}
  </div>
</details>
