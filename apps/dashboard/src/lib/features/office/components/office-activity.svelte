<script lang="ts">
  import FlameIcon from '@lucide/svelte/icons/flame';
  import { Button } from '@cio/ui/base/button';
  import * as Sheet from '@cio/ui/base/sheet';

  import LearningActivityRecord from '$features/learning-stats/components/learning-activity-record.svelte';
  import { t } from '$lib/utils/functions/translations';

  interface Props {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** Called just before the person leaves for the learning home, so the page can bring them back. */
    onLeave?: () => void;
  }

  let { open, onOpenChange, onLeave }: Props = $props();
</script>

<Sheet.Root {open} {onOpenChange}>
  <Sheet.Content side="right" class="flex w-full flex-col gap-0 p-0 sm:max-w-xl" data-testid="office-activity">
    <Sheet.Header class="ui:border-border border-b px-5 py-4">
      <div class="flex items-start gap-3 pr-8">
        <span
          class="flex size-10 flex-none items-center justify-center rounded-full bg-gradient-to-br from-amber-400 to-orange-600 text-white shadow-sm"
          aria-hidden="true"
        >
          <FlameIcon class="custom size-5" />
        </span>
        <div class="min-w-0">
          <Sheet.Title>{$t('office.activity.title')}</Sheet.Title>
          <Sheet.Description>{$t('office.activity.description')}</Sheet.Description>
        </div>
      </div>
    </Sheet.Header>

    <div class="min-h-0 flex-1 overflow-y-auto px-5 py-4">
      <LearningActivityRecord />
    </div>

    <Sheet.Footer class="ui:border-border border-t px-5 py-3">
      <Button variant="outline" class="w-full" href="/lms" onclick={() => onLeave?.()}>
        {$t('office.activity.open_lms')}
      </Button>
    </Sheet.Footer>
  </Sheet.Content>
</Sheet.Root>
