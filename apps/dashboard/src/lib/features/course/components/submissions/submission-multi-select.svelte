<script lang="ts">
  import * as Popover from '@cio/ui/base/popover';
  import { Button } from '@cio/ui/base/button';
  import { Checkbox } from '@cio/ui/base/checkbox';
  import { Input } from '@cio/ui/base/input';
  import { Label } from '@cio/ui/base/label';
  import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
  import type { SubmissionFilterOption } from '$features/course/utils/submission-board-filters';

  interface Props {
    label: string;
    searchPlaceholder: string;
    selectAllLabel: string;
    clearLabel: string;
    onlyLabel: string;
    emptyLabel: string;
    options: SubmissionFilterOption[];
    selectedIds: string[];
    testId: string;
    formatSelection: (name: string) => string;
    onSelectedIdsChange: (ids: string[]) => void;
  }

  let {
    label,
    searchPlaceholder,
    selectAllLabel,
    clearLabel,
    onlyLabel,
    emptyLabel,
    options,
    selectedIds,
    testId,
    formatSelection,
    onSelectedIdsChange
  }: Props = $props();

  let open = $state(false);
  let search = $state('');

  const visibleOptions = $derived(
    options.filter((option) => option.label.toLowerCase().includes(search.trim().toLowerCase()))
  );
  const selectedOptions = $derived(options.filter((option) => selectedIds.includes(option.id)));
  const hasSelection = $derived(selectedOptions.length > 0);
  const extraCount = $derived(Math.max(selectedOptions.length - 1, 0));
  const triggerLabel = $derived.by(() => {
    if (!hasSelection) return label;

    const selectedName = selectedOptions[0]?.label ?? label;

    return formatSelection(selectedName);
  });

  function handleOpenChange(isOpen: boolean) {
    open = isOpen;

    if (!isOpen) {
      search = '';
    }
  }

  function toggle(id: string, checked: boolean) {
    if (checked) {
      onSelectedIdsChange([...selectedIds, id]);
      return;
    }

    onSelectedIdsChange(selectedIds.filter((selectedId) => selectedId !== id));
  }

  function selectAll() {
    const nextIds = [...selectedIds];
    for (const option of visibleOptions) {
      if (nextIds.includes(option.id)) continue;

      nextIds.push(option.id);
    }
    onSelectedIdsChange(nextIds);
  }
</script>

<Popover.Root {open} onOpenChange={handleOpenChange}>
  <Popover.Trigger>
    {#snippet child({ props })}
      <Button {...props} type="button" variant="outline" size="sm" {testId} class="h-auto! min-h-11 max-w-full py-2">
        <span class="min-w-0 max-w-56 text-left whitespace-normal wrap-anywhere">{triggerLabel}</span>
        {#if extraCount > 0}
          <span class="shrink-0">+{extraCount}</span>
        {/if}
        <ChevronDownIcon class="size-3.5" />
      </Button>
    {/snippet}
  </Popover.Trigger>
  <Popover.Content
    align="start"
    class="ui:bg-popover ui:text-popover-foreground ui:border-border w-80 max-w-[calc(100vw-2rem)] border p-0"
  >
    <div class="ui:border-border space-y-2 border-b p-3">
      <Input bind:value={search} placeholder={searchPlaceholder} aria-label={searchPlaceholder} class="min-h-11" />
      <div class="flex items-center justify-between gap-2">
        <Button variant="ghost" size="sm" class="ui:text-primary min-h-11" onclick={selectAll}>
          {selectAllLabel}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          class="ui:text-muted-foreground min-h-11"
          disabled={selectedIds.length === 0}
          onclick={() => onSelectedIdsChange([])}
        >
          {clearLabel}
        </Button>
      </div>
    </div>
    <div class="max-h-64 space-y-1 overflow-y-auto p-2">
      {#if visibleOptions.length === 0}
        <p class="ui:text-muted-foreground px-2 py-3 text-sm">{emptyLabel}</p>
      {:else}
        {#each visibleOptions as option (option.id)}
          <div class="group ui:hover:bg-muted flex items-center gap-2 rounded-md px-2">
            <Label class="min-h-11 min-w-0 flex-1 py-2 font-normal leading-normal wrap-anywhere">
              <Checkbox
                aria-label={option.label}
                checked={selectedIds.includes(option.id)}
                onCheckedChange={(checked) => toggle(option.id, checked === true)}
              />
              <span class="min-w-0 flex-1">{option.label}</span>
            </Label>
            <span class="ui:text-muted-foreground text-xs">{option.count}</span>
            <Button
              variant="ghost"
              size="sm"
              class="ui:text-primary min-h-11 min-w-11 text-xs"
              aria-label={`${onlyLabel} ${option.label}`}
              onclick={() => onSelectedIdsChange([option.id])}
            >
              {onlyLabel}
            </Button>
          </div>
        {/each}
      {/if}
    </div>
  </Popover.Content>
</Popover.Root>
