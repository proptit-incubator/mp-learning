<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    label: string;
    children: Snippet;
  }

  let { label, children }: Props = $props();
</script>

<ol
  class="podium-stage ui:shadow-card grid grid-cols-3 items-end gap-2 overflow-hidden rounded-2xl border px-3 pt-6 sm:gap-4 sm:px-10 sm:pt-8"
  aria-label={label}
>
  {@render children()}
</ol>

<style>
  .podium-stage {
    background:
      radial-gradient(55% 75% at 50% 0%, color-mix(in oklab, #f59e0b 16%, transparent), transparent 80%), var(--card);
  }
</style>
