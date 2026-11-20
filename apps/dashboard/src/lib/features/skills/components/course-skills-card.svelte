<script lang="ts">
  import * as Select from '@cio/ui/base/select';
  import { Button } from '@cio/ui/base/button';
  import { SKILL_MAX_PER_COURSE } from '@cio/utils/validation/skills';

  import { SettingsCard } from '$features/ui';
  import { t } from '$lib/utils/functions/translations';
  import { skillsApi } from '../api/skills.svelte';
  import { SKILL_LEVEL_VALUES, skillLevelKey } from '../utils/skill-levels';
  import SkillPicker from './skill-picker.svelte';

  interface Props {
    courseId: string;
  }

  let { courseId }: Props = $props();

  const DEFAULT_LEVEL = 2;

  let selected = $state<{ skillId: string; level: number }[]>([]);
  let saved = $state('');
  let loadedCourseId = '';

  const activeSkills = $derived((skillsApi.skills ?? []).filter((skill) => skill.status === 'ACTIVE'));
  const skillById = $derived(new Map(activeSkills.map((skill) => [skill.id, skill])));
  const isDirty = $derived(JSON.stringify(selected) !== saved);

  $effect(() => {
    if (!courseId || courseId === loadedCourseId) return;

    loadedCourseId = courseId;
    void load();
  });

  async function load() {
    if (skillsApi.skills === null) await skillsApi.listSkills();
    const skills = await skillsApi.getCourseSkills(courseId);
    selected = skills.map(({ skillId, level }) => ({ skillId, level }));
    saved = JSON.stringify(selected);
  }

  function setSkills(skillIds: string[]) {
    const existing = new Map(selected.map((item) => [item.skillId, item]));
    selected = skillIds.map((skillId) => existing.get(skillId) ?? { skillId, level: DEFAULT_LEVEL });
  }

  async function save() {
    const result = await skillsApi.setCourseSkills(courseId, selected);
    if (!result) return;

    selected = result.map(({ skillId, level }) => ({ skillId, level }));
    saved = JSON.stringify(selected);
  }
</script>

<SettingsCard id="skills" title={$t('skills.course.title')} description={$t('skills.course.description')}>
  <div class="space-y-3">
    <SkillPicker
      skills={activeSkills}
      selected={selected.map((item) => item.skillId)}
      max={SKILL_MAX_PER_COURSE}
      onchange={setSkills}
    />

    {#if selected.length}
      <div class="divide-y rounded-md border">
        {#each selected as item (item.skillId)}
          <div class="flex flex-wrap items-center gap-3 px-3 py-2">
            <span class="min-w-0 flex-1 truncate text-sm">{skillById.get(item.skillId)?.name ?? '—'}</span>
            <span class="ui:text-muted-foreground text-xs">{$t('skills.course.level_label')}</span>
            <Select.Root type="single" value={String(item.level)} onValueChange={(value) => (item.level = Number(value))}>
              <Select.Trigger class="w-40">{$t(skillLevelKey(item.level))}</Select.Trigger>
              <Select.Content>
                {#each SKILL_LEVEL_VALUES as level (level)}
                  <Select.Item value={String(level)}>{level}. {$t(skillLevelKey(level))}</Select.Item>
                {/each}
              </Select.Content>
            </Select.Root>
          </div>
        {/each}
      </div>
    {/if}

    <Button size="sm" disabled={!isDirty} loading={skillsApi.isSaving} onclick={save} testId="course-skills-save">
      {$t('skills.actions.save')}
    </Button>
  </div>
</SettingsCard>
