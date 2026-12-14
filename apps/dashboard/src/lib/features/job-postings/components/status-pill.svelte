<script lang="ts">
  interface Props {
    label: string;
    toneClass: string;
  }

  let { label, toneClass }: Props = $props();
</script>

<span class="inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap {toneClass}">
  {label}
</span>
