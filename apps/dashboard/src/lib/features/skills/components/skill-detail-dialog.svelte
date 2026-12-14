<script lang="ts">
  import * as Dialog from '@cio/ui/base/dialog';
  import { Button } from '@cio/ui/base/button';
  import BookOpenIcon from '@lucide/svelte/icons/book-open';
  import BriefcaseIcon from '@lucide/svelte/icons/briefcase';
  import ClipboardListIcon from '@lucide/svelte/icons/clipboard-list';
  import PencilIcon from '@lucide/svelte/icons/pencil';
  import PhoneCallIcon from '@lucide/svelte/icons/phone-call';

  import { t } from '$lib/utils/functions/translations';
  import { skillsApi } from '../api/skills.svelte';
  import { SKILL_LEVEL_VALUES, skillLevelKey } from '../utils/skill-levels';
  import type { Skill, SkillCourse } from '../utils/types';
  import SkillIcon from './skill-icon.svelte';
  import SkillExerciseManagerDialog from './skill-exercise-manager-dialog.svelte';
  import SkillLevelMeter from './skill-level-meter.svelte';

  interface Props {
    open: boolean;
    skill: Skill;
    /** Job roles that require this skill, with the level each one asks for. */
    roles: { name: string; targetLevel: number; isCore: boolean }[];
    /** Titles of the published practice scenarios graded on this skill. */
    scenarioTitles: string[];
    onedit: () => void;
  }

  let { open = $bindable(), skill, roles, scenarioTitles, onedit }: Props = $props();

  let courses = $state<SkillCourse[] | null>(null);
  let exercisesOpen = $state(false);

  function openExercises() {
    open = false;
    exercisesOpen = true;
  }

  $effect(() => {
    const skillId = skill.id;
    if (!open) return;

    courses = null;
    void skillsApi.listSkillCourses(skillId).then((result) => {
      if (skill.id === skillId) courses = result;
    });
  });
</script>

<Dialog.Root bind:open>
  <Dialog.Content class="max-h-[92vh] w-[95%] max-w-2xl! overflow-y-auto" data-testid="skill-detail">
    <Dialog.Header>
      <div class="flex items-center gap-3">
        <SkillIcon icon={skill.icon} size={22} badge />
        <div class="min-w-0 text-left">
          <Dialog.Title>{skill.name}</Dialog.Title>
          <Dialog.Description>{skill.categoryName ?? $t('skills.library.no_category')}</Dialog.Description>
        </div>
      </div>
    </Dialog.Header>

    <div class="space-y-6 py-2 text-sm">
      {#if skill.description}
        <p>{skill.description}</p>
      {/if}

      <section data-testid="skill-roles">
        <h3 class="flex items-center gap-2 font-semibold">
          <BriefcaseIcon size={15} class="ui:text-primary" />{$t('skills.profile.paths.title')}
        </h3>
        {#if roles.length}
          <ul class="mt-2 divide-y rounded-xl border">
            {#each roles as role (role.name)}
              <li class="flex flex-wrap items-center justify-between gap-3 px-3 py-2">
                <span class="min-w-0 truncate font-medium">
                  {role.name}
                  {#if role.isCore}
                    <span class="ui:text-muted-foreground text-xs font-normal">· {$t('skills.profile.core')}</span>
                  {/if}
                </span>
                <SkillLevelMeter level={role.targetLevel} />
              </li>
            {/each}
          </ul>
        {:else}
          <p class="ui:text-muted-foreground mt-1 text-xs">{$t('skills.library.detail.no_roles')}</p>
        {/if}
      </section>

      <section>
        <h3 class="font-semibold">{$t('skills.library.form.levels')}</h3>
        <ol class="mt-2 space-y-2">
          {#each SKILL_LEVEL_VALUES as level, index (level)}
            <li class="ui:bg-muted/40 rounded-xl px-3 py-2">
              <p class="text-xs font-semibold">{level}. {$t(skillLevelKey(level))}</p>
              <p class={skill.levelDescriptors[index]?.trim() ? '' : 'ui:text-muted-foreground'}>
                {skill.levelDescriptors[index]?.trim() || $t('skills.library.detail.no_descriptor')}
              </p>
            </li>
          {/each}
        </ol>
      </section>

      <section data-testid="skill-courses">
        <h3 class="flex items-center gap-2 font-semibold">
          <BookOpenIcon size={15} class="ui:text-primary" />{$t('skills.library.detail.courses')}
        </h3>
        {#if courses === null}
          <p class="ui:text-muted-foreground mt-1 text-xs">{$t('skills.library.detail.courses_loading')}</p>
        {:else if courses.length}
          <ul class="mt-2 divide-y rounded-xl border">
            {#each courses as course (course.id)}
              <li class="flex flex-wrap items-center justify-between gap-3 px-3 py-2">
                <a href={`/courses/${course.id}`} class="min-w-0 truncate font-medium hover:underline">
                  {course.title}
                  {#if !course.isPublished}
                    <span class="ui:text-muted-foreground text-xs font-normal">
                      · {$t('skills.library.detail.course_unpublished')}
                    </span>
                  {/if}
                </a>
                <SkillLevelMeter level={course.level} />
              </li>
            {/each}
          </ul>
        {:else}
          <p class="ui:text-muted-foreground mt-1 text-xs">{$t('skills.library.detail.no_courses')}</p>
        {/if}
      </section>

      <section>
        <h3 class="flex items-center gap-2 font-semibold">
          <PhoneCallIcon size={15} class="ui:text-primary" />{$t('skills.library.detail.scenarios')}
        </h3>
        {#if scenarioTitles.length}
          <ul class="mt-2 list-disc space-y-1 pl-5">
            {#each scenarioTitles as title (title)}
              <li>{title}</li>
            {/each}
          </ul>
        {:else}
          <p class="mt-1 text-xs text-amber-600">{$t('skills.library.no_scenarios')}</p>
        {/if}
      </section>
    </div>

    <Dialog.Footer>
      <Button variant="outline" onclick={() => (open = false)}>{$t('skills.library.detail.close')}</Button>
      <Button variant="outline" onclick={openExercises} testId="skill-detail-exercises">
        <ClipboardListIcon size={14} />{$t('skill_exercises.admin.entry')}
      </Button>
      <Button onclick={onedit} testId="skill-detail-edit">
        <PencilIcon size={14} />{$t('skills.actions.edit')}
      </Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>

<SkillExerciseManagerDialog bind:open={exercisesOpen} skill={{ id: skill.id, name: skill.name }} />
