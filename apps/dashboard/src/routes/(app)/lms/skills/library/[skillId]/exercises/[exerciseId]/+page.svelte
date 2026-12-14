<script lang="ts">
  import { page } from '$app/state';
  import { SkillExerciseAttemptPage } from '$features/skills/pages';

  const skillId = $derived(page.params.skillId as string);
  const exerciseId = $derived(page.params.exerciseId as string);
</script>

{#key exerciseId}
  <SkillExerciseAttemptPage {skillId} {exerciseId} />
{/key}
