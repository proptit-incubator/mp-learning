<script lang="ts">
  import * as Dialog from '@cio/ui/base/dialog';
  import { Badge, type BadgeVariant } from '@cio/ui/base/badge';
  import { Button } from '@cio/ui/base/button';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import type { TSkillExerciseStatus } from '@cio/utils/validation/skills';
  import ClipboardListIcon from '@lucide/svelte/icons/clipboard-list';
  import PencilIcon from '@lucide/svelte/icons/pencil';
  import PlusIcon from '@lucide/svelte/icons/plus';
  import Trash2Icon from '@lucide/svelte/icons/trash-2';

  import { DeleteModal } from '$features/ui';
  import { t } from '$lib/utils/functions/translations';
  import { skillExercisesApi, type ManagedSkillExercise } from '../api/skill-exercises.svelte';
  import { skillLevelKey } from '../utils/skill-levels';
  import SkillExerciseForm from './skill-exercise-form.svelte';

  interface Props {
    open: boolean;
    skill: { id: string; name: string };
  }

  let { open = $bindable(), skill }: Props = $props();

  const STATUS_VARIANT: Record<TSkillExerciseStatus, BadgeVariant> = {
    DRAFT: 'secondary',
    PUBLISHED: 'success',
    ARCHIVED: 'outline'
  };

  let editing = $state<{ exercise: ManagedSkillExercise | null } | null>(null);
  let formKey = $state(0);
  let deleting = $state<ManagedSkillExercise | null>(null);
  let deleteOpen = $state(false);
  let loadedSkillId = '';

  $effect(() => {
    if (!open || loadedSkillId === skill.id) return;

    loadedSkillId = skill.id;
    skillExercisesApi.exercises = null;
    void skillExercisesApi.listExercises(skill.id);
  });

  function edit(exercise: ManagedSkillExercise | null) {
    skillExercisesApi.resetErrors();
    formKey += 1;
    editing = { exercise };
  }

  function closeForm() {
    skillExercisesApi.resetErrors();
    editing = null;
  }

  function handleOpenChange(nextOpen: boolean) {
    open = nextOpen;
    if (!nextOpen) {
      closeForm();
      loadedSkillId = '';
    }
  }

  function askDelete(exercise: ManagedSkillExercise) {
    deleting = exercise;
    deleteOpen = true;
  }

  async function confirmDelete() {
    if (!deleting) return;

    const deleted = await skillExercisesApi.deleteExercise(skill.id, deleting.id);
    if (deleted) deleteOpen = false;
  }
</script>

<Dialog.Root {open} onOpenChange={handleOpenChange}>
  <Dialog.Content class="max-h-[92vh] w-[95%] max-w-3xl! overflow-y-auto" data-testid="skill-exercise-manager">
    <Dialog.Header>
      <Dialog.Title>{$t('skill_exercises.admin.title_for', { skill: skill.name })}</Dialog.Title>
      <Dialog.Description>{$t('skill_exercises.admin.description_hint')}</Dialog.Description>
    </Dialog.Header>

    {#if editing}
      {#key formKey}
        <SkillExerciseForm skillId={skill.id} exercise={editing.exercise} onclose={closeForm} />
      {/key}
    {:else}
      <div class="space-y-3 py-2">
        {#if skillExercisesApi.exercises === null}
          <Skeleton class="h-24 w-full rounded-xl" />
        {:else if skillExercisesApi.exercises.length === 0}
          <div
            class="ui:text-muted-foreground flex flex-col items-center gap-2 rounded-xl border border-dashed p-6 text-sm"
          >
            <ClipboardListIcon size={22} />
            <p>{$t('skill_exercises.admin.empty')}</p>
          </div>
        {:else}
          <ul class="divide-y rounded-xl border">
            {#each skillExercisesApi.exercises as exercise (exercise.id)}
              <li class="flex flex-wrap items-center gap-3 px-4 py-3">
                <div class="min-w-0 flex-1">
                  <p class="truncate text-sm font-medium">{exercise.title}</p>
                  <p class="ui:text-muted-foreground text-xs">
                    {$t(skillLevelKey(exercise.level))} · {$t('skill_exercises.question_count', {
                      count: exercise.questions.length
                    })} · {$t('skill_exercises.pass_at', { percent: exercise.passPercent })}
                  </p>
                </div>
                <Badge variant={STATUS_VARIANT[exercise.status]}
                  >{$t(`skill_exercises.statuses.${exercise.status}`)}</Badge
                >
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onclick={() => edit(exercise)}
                  aria-label={$t('skill_exercises.admin.edit')}
                >
                  <PencilIcon size={15} />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onclick={() => askDelete(exercise)}
                  aria-label={$t('skill_exercises.admin.delete')}
                >
                  <Trash2Icon size={15} />
                </Button>
              </li>
            {/each}
          </ul>
        {/if}
      </div>

      <Dialog.Footer>
        <Button variant="outline" onclick={() => handleOpenChange(false)}>{$t('skill_exercises.admin.close')}</Button>
        <Button onclick={() => edit(null)} testId="skill-exercise-new">
          <PlusIcon size={14} />{$t('skill_exercises.admin.new')}
        </Button>
      </Dialog.Footer>
    {/if}
  </Dialog.Content>
</Dialog.Root>

<DeleteModal bind:open={deleteOpen} isLoading={skillExercisesApi.isLoading} onDelete={confirmDelete} />
