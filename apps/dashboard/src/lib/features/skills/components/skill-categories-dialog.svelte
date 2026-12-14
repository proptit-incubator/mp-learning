<script lang="ts">
  import * as Dialog from '@cio/ui/base/dialog';
  import { Button } from '@cio/ui/base/button';
  import { Input } from '@cio/ui/base/input';
  import { IconButton } from '@cio/ui/custom/icon-button';
  import ArrowDownIcon from '@lucide/svelte/icons/arrow-down';
  import ArrowUpIcon from '@lucide/svelte/icons/arrow-up';
  import Trash2Icon from '@lucide/svelte/icons/trash-2';

  import { t } from '$lib/utils/functions/translations';
  import { skillsApi } from '../api/skills.svelte';
  import type { Skill, SkillCategory } from '../utils/types';

  interface Props {
    open: boolean;
    categories: SkillCategory[];
    skills: Skill[];
  }

  let { open = $bindable(), categories, skills }: Props = $props();

  let newName = $state('');
  let names = $state<Record<string, string>>({});
  let confirmingId = $state<string | null>(null);

  const skillCount = $derived.by(() => {
    const counts = new Map<string, number>();
    for (const skill of skills) {
      if (skill.categoryId) counts.set(skill.categoryId, (counts.get(skill.categoryId) ?? 0) + 1);
    }

    return counts;
  });

  function nameOf(category: SkillCategory): string {
    return names[category.id] ?? category.name;
  }

  async function add() {
    const name = newName.trim();
    if (!name) return;

    if (await skillsApi.saveCategory(null, name)) newName = '';
  }

  async function rename(category: SkillCategory) {
    const name = nameOf(category).trim();
    if (!name || name === category.name) {
      delete names[category.id];

      return;
    }

    if (await skillsApi.saveCategory(category.id, name)) delete names[category.id];
  }

  function move(index: number, offset: number) {
    const ids = categories.map((category) => category.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(index + offset, 0, moved);
    void skillsApi.reorderCategories(ids);
  }

  async function remove(categoryId: string) {
    if (await skillsApi.deleteCategory(categoryId)) confirmingId = null;
  }
</script>

<Dialog.Root bind:open>
  <Dialog.Content class="max-h-[92vh] w-[95%] max-w-lg! overflow-y-auto" data-testid="skill-categories">
    <Dialog.Header>
      <Dialog.Title>{$t('skills.categories.title')}</Dialog.Title>
      <Dialog.Description>{$t('skills.categories.description')}</Dialog.Description>
    </Dialog.Header>

    <form
      class="flex gap-2"
      onsubmit={(event) => {
        event.preventDefault();
        void add();
      }}
    >
      <Input
        bind:value={newName}
        placeholder={$t('skills.categories.new_placeholder')}
        maxlength={60}
        class="h-9"
        data-testid="skill-category-new"
      />
      <Button type="submit" loading={skillsApi.isSaving} disabled={!newName.trim()}>
        {$t('skills.categories.add')}
      </Button>
    </form>

    {#if categories.length}
      <ul class="divide-y rounded-xl border">
        {#each categories as category, index (category.id)}
          <li class="flex items-center gap-2 px-3 py-2">
            {#if confirmingId === category.id}
              <span class="min-w-0 flex-1 text-sm">
                {$t('skills.categories.delete_confirm', {
                  name: category.name,
                  count: skillCount.get(category.id) ?? 0
                })}
              </span>
              <Button size="sm" variant="outline" onclick={() => (confirmingId = null)}>
                {$t('skills.actions.cancel')}
              </Button>
              <Button size="sm" variant="destructive" onclick={() => remove(category.id)}>
                {$t('skills.actions.delete')}
              </Button>
            {:else}
              <Input
                value={nameOf(category)}
                oninput={(event) => (names[category.id] = event.currentTarget.value)}
                onblur={() => rename(category)}
                onkeydown={(event) => {
                  if (event.key === 'Enter') event.currentTarget.blur();
                }}
                maxlength={60}
                class="h-8 min-w-0 flex-1"
                aria-label={$t('skills.categories.name')}
              />
              <span class="ui:text-muted-foreground w-16 shrink-0 text-right text-xs tabular-nums">
                {$t('skills.categories.skill_count', { count: skillCount.get(category.id) ?? 0 })}
              </span>
              <IconButton
                size="icon-sm"
                disabled={index === 0}
                aria-label={$t('skills.categories.move_up')}
                onclick={() => move(index, -1)}
              >
                <ArrowUpIcon class="size-4" />
              </IconButton>
              <IconButton
                size="icon-sm"
                disabled={index === categories.length - 1}
                aria-label={$t('skills.categories.move_down')}
                onclick={() => move(index, 1)}
              >
                <ArrowDownIcon class="size-4" />
              </IconButton>
              <IconButton
                size="icon-sm"
                aria-label={$t('skills.actions.delete')}
                onclick={() => (confirmingId = category.id)}
              >
                <Trash2Icon class="size-4" />
              </IconButton>
            {/if}
          </li>
        {/each}
      </ul>
    {:else}
      <p class="ui:text-muted-foreground rounded-xl border border-dashed px-4 py-6 text-center text-sm">
        {$t('skills.categories.empty')}
      </p>
    {/if}

    <Dialog.Footer>
      <Button variant="outline" onclick={() => (open = false)}>{$t('skills.library.detail.close')}</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
