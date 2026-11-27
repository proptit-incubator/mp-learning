<script lang="ts">
  import { tick, untrack } from 'svelte';
  import * as Dialog from '@cio/ui/base/dialog';
  import * as Field from '@cio/ui/base/field';
  import * as Select from '@cio/ui/base/select';
  import { Button } from '@cio/ui/base/button';
  import { Badge } from '@cio/ui/base/badge';
  import { Switch } from '@cio/ui/base/switch';
  import { InputField } from '@cio/ui/custom/input-field';
  import { TextareaField } from '@cio/ui/custom/textarea-field';

  import { t } from '$lib/utils/functions/translations';
  import { practiceApi } from '$features/practice/api/practice.svelte';
  import {
    DIFFICULTY_LABEL_KEYS,
    emptyScenarioDraft,
    scenarioToDraft,
    toDifficulty
  } from '$features/practice/utils/practice-utils';
  import type {
    ManagedPracticeScenario,
    PracticeScenarioDraft,
    ScenarioFormMode
  } from '$features/practice/utils/types';
  import { PRACTICE_DIFFICULTIES } from '@cio/utils/validation/practice';
  import { SKILL_MAX_PER_SCENARIO } from '@cio/utils/validation/skills';
  import { skillsApi } from '$features/skills/api/skills.svelte';
  import SkillPicker from '$features/skills/components/skill-picker.svelte';
  import CustomerAvatar from './customer-avatar.svelte';
  import DifficultyIndicator from './difficulty-indicator.svelte';
  import ScenarioBriefCard from './scenario-brief-card.svelte';

  interface Props {
    open: boolean;
    scenario: ManagedPracticeScenario | null;
    initialDraft?: PracticeScenarioDraft | null;
    mode?: ScenarioFormMode;
    voices: string[];
    defaultVoice: string;
    onSaved?: (title: string) => void;
  }

  let {
    open = $bindable(),
    scenario,
    initialDraft = null,
    mode = 'manual',
    voices,
    defaultVoice,
    onSaved
  }: Props = $props();

  const DEFAULT_VOICE_VALUE = 'default';

  const draft = $state(untrack(() => initialFormDraft()));

  const isEdit = $derived(scenario !== null);
  const isDuplicate = $derived(mode === 'duplicate');
  const activeSkills = $derived((skillsApi.skills ?? []).filter((skill) => skill.status === 'ACTIVE'));
  let previewOpen = $state(false);
  let scrollBody = $state<HTMLDivElement>();
  let editorScrollTop = 0;
  const previewBrief = $derived({
    persona: draft.persona.trim() || $t('practice.admin.preview.empty_persona'),
    objective: draft.objective.trim(),
    tip: draft.tip.trim()
  });
  const previewSkills = $derived(
    (draft.skillIds ?? []).flatMap((id) => {
      const skill = activeSkills.find((skill) => skill.id === id);
      return skill ? [{ id: skill.id, name: skill.name }] : [];
    })
  );

  $effect(() => {
    if (open && skillsApi.skills === null) void skillsApi.listSkills();
  });
  const voiceValue = $derived(draft.voiceId || DEFAULT_VOICE_VALUE);
  const voiceLabel = $derived(draft.voiceId || $t('practice.admin.form.voice_default', { voice: defaultVoice }));

  function initialFormDraft(): PracticeScenarioDraft {
    if (initialDraft) return { ...initialDraft, skillIds: initialDraft.skillIds ?? [...(scenario?.skillIds ?? [])] };

    return scenario ? scenarioToDraft(scenario) : emptyScenarioDraft();
  }

  function handleOpenChange(nextOpen: boolean) {
    open = nextOpen;

    if (!nextOpen) practiceApi.resetErrors();
  }

  function handleVoiceChange(value: string) {
    draft.voiceId = value === DEFAULT_VOICE_VALUE ? '' : value;
  }

  async function togglePreview() {
    if (!previewOpen) editorScrollTop = scrollBody?.scrollTop ?? 0;
    previewOpen = !previewOpen;
    await tick();
    if (scrollBody) scrollBody.scrollTop = previewOpen ? 0 : editorScrollTop;
  }

  async function handleSubmit() {
    if (previewOpen || practiceApi.isSaving) return;

    const payload = {
      ...draft,
      voiceId: draft.voiceId || null,
      skillIds: draft.skillIds ?? [],
      isPublished: isDuplicate ? false : draft.isPublished
    };
    const notifySaved = onSaved;
    const saved = scenario
      ? await practiceApi.updateScenario(scenario.id, payload)
      : await practiceApi.createScenario(payload);

    if (!saved) return;

    notifySaved?.(draft.title);
    handleOpenChange(false);
  }
</script>

<Dialog.Root {open} onOpenChange={handleOpenChange}>
  <Dialog.Content class="flex! max-h-[92dvh] w-[95%]! max-w-3xl! flex-col overflow-hidden">
    <Dialog.Header class="shrink-0 pr-6 text-left">
      <Dialog.Title>
        {$t(
          isDuplicate
            ? 'practice.admin.form.duplicate_title'
            : isEdit
              ? 'practice.admin.form.edit_title'
              : 'practice.admin.form.create_title'
        )}
      </Dialog.Title>
      <Button
        size="sm"
        variant="secondary"
        class="mt-2 self-start"
        disabled={practiceApi.isSaving}
        onclick={togglePreview}
        aria-controls="practice-scenario-dialog-body"
        testId="practice-scenario-preview-toggle"
      >
        {$t(previewOpen ? 'practice.admin.preview.back' : 'practice.admin.preview.open')}
      </Button>
    </Dialog.Header>

    <div id="practice-scenario-dialog-body" bind:this={scrollBody} class="min-h-0 min-w-0 flex-1 overflow-y-auto">
      {#if previewOpen}
        <section
          id="practice-scenario-preview"
          data-testid="practice-scenario-preview"
          class="min-w-0 space-y-4 py-2 wrap-break-word"
          aria-labelledby="practice-preview-heading"
        >
          <div class="space-y-2">
            <h2 id="practice-preview-heading" class="text-lg font-semibold">{$t('practice.admin.preview.heading')}</h2>
            <p class="ui:text-muted-foreground text-sm">{$t('practice.admin.preview.description')}</p>
            <Badge variant="secondary">
              {$t(
                draft.isPublished && !isDuplicate
                  ? 'practice.admin.preview.published'
                  : 'practice.admin.preview.unpublished'
              )}
            </Badge>
          </div>
          <div class="ui:bg-card flex min-w-0 items-start gap-3 rounded-2xl border p-4">
            <CustomerAvatar name={draft.customerName} size="lg" />
            <div class="min-w-0 flex-1 space-y-1">
              <h3 class="font-semibold">{draft.title.trim() || $t('practice.admin.preview.empty_title')}</h3>
              <p class="ui:text-muted-foreground text-sm">
                {draft.customerName.trim() || $t('practice.admin.preview.empty_customer')}
              </p>
              <DifficultyIndicator difficulty={draft.difficulty} />
            </div>
          </div>
          <ScenarioBriefCard scenario={previewBrief} skills={previewSkills} />
        </section>
      {:else}
        <Field.Group class="min-w-0 py-2">
          <Field.Set>
            <Field.Legend>{$t('practice.admin.form.general')}</Field.Legend>
            <Field.Group>
              <InputField
                label={$t('practice.admin.form.title')}
                placeholder={$t('practice.admin.form.title_placeholder')}
                bind:value={draft.title}
                errorMessage={practiceApi.errors.title}
                isRequired
                testId="practice-scenario-title"
              />
              <TextareaField
                label={$t('practice.admin.form.summary')}
                placeholder={$t('practice.admin.form.summary_placeholder')}
                bind:value={draft.summary}
                errorMessage={practiceApi.errors.summary}
                rows={2}
              />
              <div class="grid gap-4 sm:grid-cols-2">
                <InputField
                  label={$t('practice.admin.form.topic')}
                  placeholder={$t('practice.admin.form.topic_placeholder')}
                  bind:value={draft.topic}
                  errorMessage={practiceApi.errors.topic}
                />
                <Field.Field>
                  <Field.Label>{$t('practice.admin.form.difficulty')}</Field.Label>
                  <Select.Root
                    type="single"
                    value={draft.difficulty}
                    onValueChange={(value) => (draft.difficulty = toDifficulty(value))}
                  >
                    <Select.Trigger class="w-full">{$t(DIFFICULTY_LABEL_KEYS[draft.difficulty])}</Select.Trigger>
                    <Select.Content>
                      {#each PRACTICE_DIFFICULTIES as difficulty (difficulty)}
                        <Select.Item value={difficulty}>{$t(DIFFICULTY_LABEL_KEYS[difficulty])}</Select.Item>
                      {/each}
                    </Select.Content>
                  </Select.Root>
                </Field.Field>
              </div>
              <Field.Field orientation="horizontal">
                <Switch
                  bind:checked={draft.isPublished}
                  disabled={isDuplicate}
                  aria-label={$t('practice.admin.form.published')}
                />
                <Field.Label>{$t('practice.admin.form.published')}</Field.Label>
              </Field.Field>
              {#if isDuplicate}
                <Field.Description>{$t('practice.admin.form.duplicate_hint')}</Field.Description>
              {/if}
            </Field.Group>
          </Field.Set>

          <Field.Separator />

          <Field.Set>
            <Field.Legend>{$t('practice.admin.form.customer')}</Field.Legend>
            <Field.Description>{$t('practice.admin.form.customer_description')}</Field.Description>
            <Field.Group>
              <InputField
                label={$t('practice.admin.form.customer_name')}
                placeholder={$t('practice.admin.form.customer_name_placeholder')}
                bind:value={draft.customerName}
                errorMessage={practiceApi.errors.customerName}
                isRequired
                testId="practice-scenario-customer"
              />
              <TextareaField
                label={$t('practice.admin.form.persona')}
                placeholder={$t('practice.admin.form.persona_placeholder')}
                helperMessage={$t('practice.admin.form.persona_helper')}
                bind:value={draft.persona}
                errorMessage={practiceApi.errors.persona}
                isRequired
                rows={5}
                testId="practice-scenario-persona"
              />
              <TextareaField
                label={$t('practice.admin.form.hidden_context')}
                placeholder={$t('practice.admin.form.hidden_context_placeholder')}
                helperMessage={$t('practice.admin.form.hidden_context_helper')}
                bind:value={draft.hiddenContext}
                errorMessage={practiceApi.errors.hiddenContext}
                rows={3}
                testId="practice-scenario-hidden-context"
              />
              <div class="grid gap-4 sm:grid-cols-2">
                <InputField
                  label={$t('practice.admin.form.opening_line')}
                  placeholder={$t('practice.admin.form.opening_line_placeholder')}
                  helperMessage={$t('practice.admin.form.opening_line_helper')}
                  bind:value={draft.openingLine}
                  errorMessage={practiceApi.errors.openingLine}
                  testId="practice-scenario-opening-line"
                />
                <Field.Field>
                  <Field.Label>{$t('practice.admin.form.voice')}</Field.Label>
                  <Select.Root type="single" value={voiceValue} onValueChange={handleVoiceChange}>
                    <Select.Trigger class="w-full">{voiceLabel}</Select.Trigger>
                    <Select.Content>
                      <Select.Item value={DEFAULT_VOICE_VALUE}>
                        {$t('practice.admin.form.voice_default', { voice: defaultVoice })}
                      </Select.Item>
                      {#each voices as voice (voice)}
                        <Select.Item value={voice}>{voice}</Select.Item>
                      {/each}
                    </Select.Content>
                  </Select.Root>
                  {#if practiceApi.errors.voiceId}
                    <Field.Error>{practiceApi.errors.voiceId}</Field.Error>
                  {/if}
                </Field.Field>
              </div>
            </Field.Group>
          </Field.Set>

          <Field.Separator />

          <Field.Set>
            <Field.Legend>{$t('practice.admin.form.coaching')}</Field.Legend>
            <Field.Group>
              <TextareaField
                label={$t('practice.admin.form.objective')}
                placeholder={$t('practice.admin.form.objective_placeholder')}
                bind:value={draft.objective}
                errorMessage={practiceApi.errors.objective}
                rows={2}
                testId="practice-scenario-objective"
              />
              <InputField
                label={$t('practice.admin.form.tip')}
                placeholder={$t('practice.admin.form.tip_placeholder')}
                bind:value={draft.tip}
                errorMessage={practiceApi.errors.tip}
                testId="practice-scenario-tip"
              />
              <Field.Field>
                <Field.Label>{$t('practice.admin.form.skills')}</Field.Label>
                <Field.Description>{$t('practice.admin.form.skills_hint')}</Field.Description>
                <SkillPicker
                  skills={activeSkills}
                  selected={draft.skillIds ?? []}
                  max={SKILL_MAX_PER_SCENARIO}
                  onchange={(skillIds) => (draft.skillIds = skillIds)}
                />
              </Field.Field>
              <TextareaField
                label={$t('practice.admin.form.criteria')}
                placeholder={$t('practice.admin.form.criteria_placeholder')}
                helperMessage={$t('practice.admin.form.criteria_helper')}
                bind:value={draft.evaluationCriteria}
                errorMessage={practiceApi.errors.evaluationCriteria}
                rows={4}
                testId="practice-scenario-criteria"
              />
              <TextareaField
                label={$t('learning_coach.critical_rules')}
                helperMessage={$t('learning_coach.critical_rules_hint')}
                bind:value={draft.criticalErrors}
                rows={3}
              />
            </Field.Group>
          </Field.Set>
        </Field.Group>
      {/if}
    </div>

    {#if !previewOpen}
      <Dialog.Footer class="shrink-0">
        <Button size="sm" variant="outline" onclick={() => handleOpenChange(false)}>
          {$t('practice.admin.form.cancel')}
        </Button>
        <Button size="sm" loading={practiceApi.isSaving} onclick={handleSubmit} testId="practice-scenario-save">
          {$t('practice.admin.form.save')}
        </Button>
      </Dialog.Footer>
    {/if}
  </Dialog.Content>
</Dialog.Root>
