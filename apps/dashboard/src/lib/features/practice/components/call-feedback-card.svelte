<script lang="ts">
  import { Button } from '@cio/ui/base/button';
  import { Progress } from '@cio/ui/base/progress';
  import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
  import CircleDashedIcon from '@lucide/svelte/icons/circle-dashed';
  import LightbulbIcon from '@lucide/svelte/icons/lightbulb';
  import TrendingUpIcon from '@lucide/svelte/icons/trending-up';

  import { t } from '$lib/utils/functions/translations';
  import { practiceApi } from '$features/practice/api/practice.svelte';
  import { formatCallDuration, scoreToneClass } from '$features/practice/utils/practice-utils';
  import type { PracticeCallDetail } from '$features/practice/utils/types';
  import SkillLevelMeter from '$features/skills/components/skill-level-meter.svelte';
  import { skillLevelKey } from '$features/skills/utils/skill-levels';

  interface Props {
    call: PracticeCallDetail;
    onUpdated?: (call: PracticeCallDetail) => void;
    onEvidence?: (turnIndex: number) => void;
  }

  let { call, onUpdated, onEvidence }: Props = $props();

  async function regrade() {
    const updated = await practiceApi.regradeCall(call.id);
    if (updated) onUpdated?.(updated);
  }

  const feedback = $derived(call.feedback);
  const agentSpoke = $derived(call.transcript.some((turn) => turn.speaker === 'agent'));
  const skillGrades = $derived(new Map((call.feedback?.skills ?? []).map((grade) => [grade.skillId, grade])));
  const gradedBySkills = $derived(call.skills.length > 0 && call.feedback?.skills !== undefined);
  const criticalFindings = $derived(call.feedback?.criticalFindings ?? []);
</script>

<section class="ui:bg-card rounded-2xl border p-5" data-testid="practice-feedback">
  <div class="flex items-center justify-between gap-3">
    <p class="text-sm font-semibold">{$t('practice.feedback.title')}</p>
    {#if call.durationSeconds !== null}
      <span class="ui:text-muted-foreground text-xs">
        {$t('practice.feedback.duration', { duration: formatCallDuration(call.durationSeconds) })}
      </span>
    {/if}
  </div>

  {#if call.status !== 'ENDED'}
    <p class="ui:text-muted-foreground mt-3 text-sm">{$t('practice.feedback.not_finished')}</p>
  {:else if !feedback}
    <p class="ui:text-muted-foreground mt-3 text-sm">
      {$t(agentSpoke ? 'practice.feedback.failed' : 'practice.feedback.no_feedback')}
    </p>
    {#if agentSpoke && onUpdated}
      <Button
        size="sm"
        variant="outline"
        class="mt-3"
        loading={practiceApi.isGrading}
        onclick={regrade}
        testId="practice-call-regrade"
      >
        {$t('practice.feedback.regrade')}
      </Button>
    {/if}
  {:else}
    <div
      class="mt-3 flex items-center gap-3 rounded-xl px-4 py-3 {call.passed
        ? 'bg-emerald-50 dark:bg-emerald-950/30'
        : 'bg-amber-50 dark:bg-amber-950/30'}"
      data-testid="practice-result"
    >
      {#if call.passed}
        <CircleCheckIcon class="size-7 shrink-0 text-emerald-600" />
      {:else}
        <CircleDashedIcon class="size-7 shrink-0 text-amber-600" />
      {/if}
      <div class="min-w-0 flex-1">
        <p class="font-semibold">
          {$t(
            feedback.qaOutcome
              ? feedback.qaOutcome === 'PASSED'
                ? 'learning_coach.qa_passed'
                : 'learning_coach.qa_failed'
              : criticalFindings.length
                ? 'learning_coach.qa_required'
                : feedback.insufficientEvidence
                  ? 'learning_coach.insufficient_evidence'
                  : call.passed
                    ? 'practice.result.passed'
                    : 'practice.result.not_passed'
          )}
        </p>
        {#if gradedBySkills && !feedback.insufficientEvidence && !criticalFindings.length}
          <p class="ui:text-muted-foreground text-xs">
            {$t('practice.result.rule', { level: $t(skillLevelKey(call.passLevel)) })}
          </p>
        {/if}
      </div>
      {#if !feedback.insufficientEvidence && !criticalFindings.length}
        <p class="shrink-0 text-2xl font-bold tabular-nums {scoreToneClass(feedback.score)}">
          {feedback.score}<span class="ui:text-muted-foreground text-sm font-medium"
            >{$t('practice.feedback.score_suffix')}</span
          >
        </p>
      {/if}
    </div>
    <p class="mt-3 text-sm leading-relaxed">{feedback.summary}</p>
    {#if criticalFindings.length}
      <ul class="ui:bg-muted/50 mt-3 space-y-3 rounded-lg px-3 py-3 text-sm">
        {#each criticalFindings as finding, index (index)}
          <li>
            <p class="font-medium">{finding.rule}</p>
            <p class="mt-1 text-xs italic">“{finding.evidence}”</p>
            {#if onEvidence}
              <Button class="mt-2" size="sm" variant="outline" onclick={() => onEvidence?.(finding.evidenceTurnIndex)}>
                {$t('learning_coach.view_evidence')}
              </Button>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
    {#if feedback.gradingRevision}
      <details class="ui:text-muted-foreground mt-2 text-xs">
        <summary class="cursor-pointer">{$t('learning_coach.grading_revision')}</summary>
        <code class="mt-1 block break-all">{feedback.gradingRevision}</code>
      </details>
    {/if}

    {#if gradedBySkills}
      <p class="mt-5 text-xs font-semibold tracking-wide uppercase">{$t('skills.call.title')}</p>
      <ul class="mt-2 space-y-3" data-testid="practice-skill-levels">
        {#each call.skills as skill (skill.skillId)}
          {@const grade = skillGrades.get(skill.skillId)}
          {@const level = skill.reviewLevel ?? skill.aiLevel}
          <li class="rounded-lg border p-3">
            <div class="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span class="font-medium">{skill.name}</span>
              <span class="flex items-center gap-2 text-xs">
                <SkillLevelMeter {level} targetLevel={call.passLevel} />
              </span>
              {#if skill.reviewLevel !== null}
                <span class="ui:text-muted-foreground w-full text-xs">{$t('skills.call.reviewed_note')}</span>
              {/if}
            </div>
            {#if level !== null && skill.levelDescriptors[level - 1]}
              <p class="ui:text-muted-foreground mt-1.5 text-xs">{skill.levelDescriptors[level - 1]}</p>
            {/if}
            {#if grade?.evidence}
              <p class="mt-2 border-l-2 pl-2 text-xs italic">“{grade.evidence}”</p>
              {#if grade.evidenceTurnIndex !== undefined && onEvidence}
                {@const turnIndex = grade.evidenceTurnIndex}
                <Button class="mt-2" size="sm" variant="outline" onclick={() => onEvidence?.(turnIndex)}>
                  {$t('learning_coach.view_evidence')}
                </Button>
              {/if}
              {#if call.coachAvailable}
                <Button
                  class="mt-2"
                  size="sm"
                  variant="outline"
                  href={`/lms/coach?call=${call.id}&skill=${skill.skillId}`}
                >
                  {$t('learning_coach.rehearse_evidence')}
                </Button>
              {/if}
            {/if}
            {#if grade?.comment}
              <p class="mt-1.5 text-xs">{grade.comment}</p>
            {/if}
            {#if grade?.betterLine}
              <p class="ui:bg-muted/60 mt-2 flex gap-2 rounded-md p-2 text-xs">
                <LightbulbIcon class="ui:text-primary mt-0.5 size-3.5 shrink-0" />
                <span><span class="font-medium">{$t('skills.call.better_line')}</span> “{grade.betterLine}”</span>
              </p>
            {/if}
          </li>
        {/each}
      </ul>
    {:else if feedback.criteria.length}
      <p class="mt-5 text-xs font-semibold tracking-wide uppercase">{$t('practice.feedback.criteria')}</p>
      <ul class="mt-2 space-y-3">
        {#each feedback.criteria as criterion (criterion.name)}
          <li>
            <div class="flex items-center justify-between gap-2 text-sm">
              <span class="font-medium">{criterion.name}</span>
              <span class="shrink-0 tabular-nums {scoreToneClass(criterion.score * 10)}">{criterion.score}/10</span>
            </div>
            <Progress value={criterion.score * 10} class="mt-1.5 h-1.5" />
            <p class="ui:text-muted-foreground mt-1 text-xs">{criterion.comment}</p>
          </li>
        {/each}
      </ul>
    {/if}

    {#if feedback.strengths.length}
      <p class="mt-5 text-xs font-semibold tracking-wide uppercase">{$t('practice.feedback.strengths')}</p>
      <ul class="mt-2 space-y-1.5">
        {#each feedback.strengths as strength (strength)}
          <li class="flex gap-2 text-sm">
            <CircleCheckIcon class="ui:text-success-foreground mt-0.5 size-4 shrink-0" />
            <span>{strength}</span>
          </li>
        {/each}
      </ul>
    {/if}

    {#if feedback.improvements.length}
      <p class="mt-5 text-xs font-semibold tracking-wide uppercase">{$t('practice.feedback.improvements')}</p>
      <ul class="mt-2 space-y-1.5">
        {#each feedback.improvements as improvement (improvement)}
          <li class="flex gap-2 text-sm">
            <TrendingUpIcon class="ui:text-warning-foreground mt-0.5 size-4 shrink-0" />
            <span>{improvement}</span>
          </li>
        {/each}
      </ul>
    {/if}
  {/if}
</section>
