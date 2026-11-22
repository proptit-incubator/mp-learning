<script lang="ts">
  import { Button } from '@cio/ui/base/button';
  import PhoneCallIcon from '@lucide/svelte/icons/phone-call';

  import { t } from '$lib/utils/functions/translations';
  import CustomerAvatar from './customer-avatar.svelte';
  import DifficultyIndicator from './difficulty-indicator.svelte';
  import type { PracticeHomeScenario } from '$features/practice/utils/types';

  interface Props {
    scenario: PracticeHomeScenario;
    href: string;
    /** Small label above the title: "Được giao cho bạn" or "Nên luyện tiếp". */
    eyebrow: string;
    reason: string;
    note?: string;
  }

  let { scenario, href, eyebrow, reason, note = '' }: Props = $props();
</script>

<section
  class="ui:border-primary/25 ui:bg-primary/5 flex flex-wrap items-center gap-4 rounded-2xl border p-5"
  data-testid="practice-next"
>
  <CustomerAvatar name={scenario.customerName} size="lg" />
  <div class="min-w-0 flex-1 basis-64">
    <p class="ui:text-primary text-xs font-semibold tracking-wide uppercase">{eyebrow}</p>
    <h2 class="mt-0.5 text-lg leading-snug font-semibold">{scenario.title}</h2>
    <p class="mt-1 text-sm">{reason}</p>
    {#if note}
      <p class="ui:text-muted-foreground mt-1 text-sm italic">“{note}”</p>
    {/if}
    <div class="mt-2 flex flex-wrap items-center gap-1.5">
      <DifficultyIndicator difficulty={scenario.difficulty} />
      {#each scenario.skills as skill (skill.id)}
        <span class="ui:bg-background rounded-md border px-2 py-0.5 text-xs">{skill.name}</span>
      {/each}
    </div>
  </div>
  <Button {href} size="lg" class="shrink-0" testId="practice-next-start">
    <PhoneCallIcon class="size-4" />
    {$t(scenario.attempts > 0 ? 'practice.next.retry' : 'practice.next.start')}
  </Button>
</section>
