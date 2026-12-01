<script lang="ts">
  import type { Component } from 'svelte';

  interface Props {
    icon: Component;
    label: string;
    value: number;
    unit: string;
    hint: string;
  }

  let { icon: Icon, label, value, unit, hint }: Props = $props();
</script>

<div class="ui:bg-card ui:shadow-card flex items-center gap-3 rounded-xl border p-4 md:p-5">
  <span class="ui:bg-info-soft ui:text-info-foreground grid size-10 shrink-0 place-items-center rounded-xl">
    <Icon class="custom size-[18px]" strokeWidth={1.8} />
  </span>
  <div class="min-w-0">
    <p class="ui:text-muted-foreground text-xs font-medium">{label}</p>
    <p class="flex items-baseline gap-1">
      <span class="text-2xl leading-tight font-semibold tracking-tight tabular-nums">{value.toLocaleString()}</span>
      <span class="text-sm">{unit}</span>
    </p>
    <p class="ui:text-muted-foreground text-xs">{hint}</p>
  </div>
</div>
