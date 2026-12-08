<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import CheckCircleIcon from '@lucide/svelte/icons/circle-check';
  import CircleIcon from '@lucide/svelte/icons/circle';
  import LoaderCircleIcon from '@lucide/svelte/icons/loader-circle';

  import { t } from '$lib/utils/functions/translations';
  import { CourseCreator } from '@cio/ui/custom/course-creator';
  import { aiAssistantApi } from '$features/ai-assistant/api/ai-assistant.svelte';
  import ChatSessionSidebar from '$features/ai-assistant/chat-session-sidebar.svelte';
  import type { ChatSessionItem } from '$features/ai-assistant/utils/types';
  import { courseApi } from '$features/course/api';
  import HomeTemplateSection from '$features/course/components/home-template-section.svelte';
  import {
    clearInitialChatModel,
    clearInitialChatPrompt,
    clearInitialChatTemplateId,
    initialChatFiles,
    rememberActiveConversation,
    setInitialChatModel,
    setInitialChatPrompt,
    setInitialChatTemplateId
  } from '$features/ai-assistant/utils/store';
  import PaperclipIcon from '@lucide/svelte/icons/paperclip';
  import FileTextIcon from '@lucide/svelte/icons/file-text';
  import XIcon from '@lucide/svelte/icons/x';
  import { MAX_CHAT_ATTACHMENTS } from '@cio/utils/validation/agent';
  import { snackbar } from '$features/ui/snackbar/store';
  import { DISPLAY_BY_ID } from '$features/ai-assistant/utils/template-display';
  import { COURSE_TEMPLATES, type CourseTemplate, type CourseTemplateId } from '@cio/ai-assistant';
  import GraduationCapIcon from '@lucide/svelte/icons/graduation-cap';
  import CompassIcon from '@lucide/svelte/icons/compass';
  import AwardIcon from '@lucide/svelte/icons/award';
  import { currentOrg, currentOrgPath, isFreePlan } from '$lib/utils/store/org';
  import { aiEnabled } from '$lib/utils/store/ai';
  import { openUpgradeModal } from '$lib/utils/store/upgrade-modal';
  import { AI_CHAT_MODEL_STORAGE_KEY, AI_DOCUMENT_ACCEPT } from '$features/ai-assistant/utils/constants';
  import {
    AGENT_MODELS,
    DEFAULT_PICKER_MODEL_ID,
    UI_PICKER_MODEL_IDS,
    type AgentModelId
  } from '@cio/utils/agent-models';

  type CreatingStep = 'reading' | 'naming' | 'building';

  $effect(() => {
    if ($aiEnabled !== false) return;

    if ($currentOrg.siteName) {
      goto(`${$currentOrgPath}/dash`);
    }
  });

  let listedRecentSessionsOrgId = '';

  $effect(() => {
    const organizationId = $currentOrg.id;
    if (!organizationId || $aiEnabled !== true || organizationId === listedRecentSessionsOrgId) return;

    listedRecentSessionsOrgId = organizationId;
    void aiAssistantApi.listRecentConversations();
  });

  const recentSessions = $derived<ChatSessionItem[]>(
    (aiAssistantApi.recentConversations ?? []).map((conversation) => ({
      id: conversation.id,
      title: conversation.title,
      updatedAt: conversation.updatedAt,
      subtitle: conversation.courseTitle
    }))
  );

  function openRecentSession(session: ChatSessionItem) {
    const conversation = aiAssistantApi.recentConversations?.find((item) => item.id === session.id);
    if (!conversation) return;

    rememberActiveConversation(conversation.courseId, conversation.id);
    goto(resolve(`/courses/${conversation.courseId}/lessons`, {}));
  }

  const steps: { key: CreatingStep; label: string }[] = [
    { key: 'reading', label: t.get('course.creator.drafting.step_reading') },
    { key: 'naming', label: t.get('course.creator.drafting.step_naming') },
    { key: 'building', label: t.get('course.creator.drafting.step_building') }
  ];

  let creatingState: 'idle' | 'creating' = $state('idle');
  let creatingStep: CreatingStep = $state('reading');
  let draftingPrompt = $state('');
  let composerPrompt = $state('');
  let pinnedTemplatePrompt: string | null = $state(null);
  let selectedTemplateId: CourseTemplateId | null = $state(null);
  let selectedModel: AgentModelId = $state(DEFAULT_PICKER_MODEL_ID);
  const paidModelIds = UI_PICKER_MODEL_IDS.filter((id) => !AGENT_MODELS[id].isFree);

  let attachedFiles = $state<File[]>([]);
  let fileInput = $state<HTMLInputElement | null>(null);

  function handleFilesPicked(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const picked = Array.from(input.files ?? []);
    input.value = '';

    const room = MAX_CHAT_ATTACHMENTS - attachedFiles.length;
    if (picked.length > room) snackbar.error('ai_assistant.too_many_documents');
    attachedFiles = [...attachedFiles, ...picked.slice(0, Math.max(0, room))];
  }

  function removeAttachedFile(index: number) {
    attachedFiles = attachedFiles.filter((_, position) => position !== index);
  }

  function isAgentModelId(value: unknown): value is AgentModelId {
    return typeof value === 'string' && (UI_PICKER_MODEL_IDS as readonly string[]).includes(value);
  }

  function stepStatus(key: CreatingStep): 'done' | 'active' | 'pending' {
    const order: CreatingStep[] = ['reading', 'naming', 'building'];
    const current = order.indexOf(creatingStep);
    const target = order.indexOf(key);

    if (target < current) return 'done';
    if (target === current) return 'active';

    return 'pending';
  }

  function handleModelChange(model: string) {
    if (!isAgentModelId(model)) return;

    if ($isFreePlan && paidModelIds.includes(model)) {
      openUpgradeModal();
      return;
    }

    selectedModel = model;

    try {
      localStorage.setItem(AI_CHAT_MODEL_STORAGE_KEY, model);
    } catch {
      // localStorage unavailable
    }
  }

  function handleLockedModelSelect() {
    openUpgradeModal();
  }

  $effect(() => {
    if (!$isFreePlan || !paidModelIds.includes(selectedModel)) {
      return;
    }

    selectedModel = DEFAULT_PICKER_MODEL_ID;

    try {
      localStorage.setItem(AI_CHAT_MODEL_STORAGE_KEY, DEFAULT_PICKER_MODEL_ID);
    } catch {
      // localStorage unavailable
    }
  });

  function selectTemplate(template: CourseTemplate) {
    composerPrompt = template.promptTemplate;
    pinnedTemplatePrompt = template.promptTemplate;
    selectedTemplateId = template.id;
  }

  $effect(() => {
    if (!selectedTemplateId || pinnedTemplatePrompt === null) {
      return;
    }

    if (composerPrompt !== pinnedTemplatePrompt) {
      selectedTemplateId = null;
      pinnedTemplatePrompt = null;
    }
  });

  async function handleCreate({ prompt, level, model }: { prompt: string; level: string; model?: string }) {
    if (isAgentModelId(model)) {
      if ($isFreePlan && paidModelIds.includes(model)) {
        openUpgradeModal();
        return;
      }

      handleModelChange(model);
    }

    draftingPrompt = prompt;
    creatingState = 'creating';
    creatingStep = 'reading';

    await new Promise((r) => setTimeout(r, 700));

    creatingStep = 'naming';

    const template = selectedTemplateId ? COURSE_TEMPLATES.find((tpl) => tpl.id === selectedTemplateId) : undefined;

    const promptIsStillTemplateDefault = template !== undefined && prompt.trim() === template.promptTemplate.trim();

    let title: string;
    let description: string;

    if (promptIsStillTemplateDefault) {
      title = t.get('course.creator.untitled_course');
      description = t.get('course.creator.untitled_course_description');
    } else {
      const meta = await aiAssistantApi.generateCourseMeta(prompt);
      title = meta?.title ?? prompt.slice(0, 80);
      description = meta?.description ?? prompt.slice(0, 150);
    }

    creatingStep = 'building';
    setInitialChatPrompt(`${prompt}\n\nLevel: ${level}.`);
    setInitialChatModel(selectedModel);
    initialChatFiles.set(attachedFiles);

    if (selectedTemplateId) {
      setInitialChatTemplateId(selectedTemplateId);
    }

    let isCourseCreated = false;

    await courseApi.create({ title, description }, (courseId) => {
      isCourseCreated = true;
      goto(resolve(`/courses/${courseId}/lessons`, {}));
    });

    if (isCourseCreated) return;

    clearInitialChatPrompt();
    clearInitialChatModel();
    clearInitialChatTemplateId();
    initialChatFiles.set([]);
    creatingState = 'idle';
    snackbar.error('snackbar.course_api.course_create_failed');
  }

  onMount(() => {
    try {
      const storedModel = localStorage.getItem(AI_CHAT_MODEL_STORAGE_KEY);

      if (isAgentModelId(storedModel)) {
        if ($isFreePlan && paidModelIds.includes(storedModel)) {
          selectedModel = DEFAULT_PICKER_MODEL_ID;
          localStorage.setItem(AI_CHAT_MODEL_STORAGE_KEY, DEFAULT_PICKER_MODEL_ID);
          return;
        }

        selectedModel = storedModel;
      }
    } catch {
      // localStorage unavailable
    }
  });
</script>

<svelte:head>
  <title>{$t('page_titles.home')} · MP Learning</title>
</svelte:head>

{#if creatingState === 'creating'}
  <div class="flex min-h-[80vh] flex-col items-center justify-center gap-6 px-4">
    <div class="flex flex-col items-center gap-2 text-center">
      <h1 class="text-2xl font-semibold">{$t('course.creator.drafting.heading')}</h1>
      <p class="ui:text-muted-foreground text-sm">
        {$t('course.creator.drafting.subtext')}
      </p>
    </div>

    <div class="ui:bg-card w-full max-w-lg rounded-2xl border p-5">
      <p class="ui:text-muted-foreground mb-5 text-sm italic">"{draftingPrompt}"</p>

      <div class="flex flex-col gap-3">
        {#each steps as step (step.key)}
          {@const status = stepStatus(step.key)}
          <div class="flex items-center gap-3">
            {#if status === 'done'}
              <CheckCircleIcon class="custom ui:text-success h-4 w-4 shrink-0" />
            {:else if status === 'active'}
              <LoaderCircleIcon class="custom ui:text-primary h-4 w-4 shrink-0 animate-spin" />
            {:else}
              <CircleIcon class="custom ui:text-muted-foreground/50 h-4 w-4 shrink-0" />
            {/if}
            <span
              class="text-sm {status === 'done'
                ? 'ui:text-muted-foreground line-through'
                : status === 'active'
                  ? 'ui:text-foreground'
                  : 'ui:text-muted-foreground'}"
            >
              {step.label}
            </span>
          </div>
        {/each}
      </div>
    </div>
  </div>
{:else}
  <div class="flex min-h-[calc(100svh-3.5rem)]">
    <ChatSessionSidebar
      class="sticky top-14 hidden h-[calc(100svh-3.5rem)] w-64 shrink-0 lg:flex"
      heading={$t('ai_assistant.sessions.recent_heading')}
      sessions={recentSessions}
      loading={aiAssistantApi.recentConversations === null}
      onSelect={openRecentSession}
    />

    <div class="flex min-w-0 flex-1 items-center justify-center px-4 py-12">
      <div class="w-full max-w-3xl">
        <CourseCreator
          heading={$t('course.creator.heading')}
          placeholder={$t('course.creator.placeholder')}
          bind:prompt={composerPrompt}
          model={selectedModel}
          levelOptions={[
            { value: 'beginner', label: $t('course.creator.level.beginner') },
            { value: 'intermediate', label: $t('course.creator.level.intermediate') },
            { value: 'advanced', label: $t('course.creator.level.advanced') }
          ]}
          lockedModelIds={$isFreePlan ? paidModelIds : []}
          onModelChange={handleModelChange}
          onLockedModelSelect={handleLockedModelSelect}
          onsubmit={handleCreate}
        >
          {#snippet attachments()}
            {#if attachedFiles.length}
              <ul class="mt-2 flex flex-wrap gap-2" aria-label={$t('course.creator.attachments_label')}>
                {#each attachedFiles as file, index (`${file.name}-${index}`)}
                  <li class="ui:bg-muted flex max-w-full items-center gap-1.5 rounded-md py-1 pr-1 pl-2 text-xs">
                    <FileTextIcon size={12} class="ui:text-primary shrink-0" />
                    <span class="max-w-[16rem] truncate">{file.name}</span>
                    <button
                      type="button"
                      class="ui:text-muted-foreground ui:hover:text-foreground rounded p-0.5"
                      aria-label={$t('ai_assistant.remove_document', { name: file.name })}
                      onclick={() => removeAttachedFile(index)}
                    >
                      <XIcon size={12} />
                    </button>
                  </li>
                {/each}
              </ul>
            {/if}
          {/snippet}
          {#snippet toolbar()}
            <input
              bind:this={fileInput}
              type="file"
              multiple
              accept={AI_DOCUMENT_ACCEPT}
              class="hidden"
              onchange={handleFilesPicked}
            />
            <button
              type="button"
              class="ui:text-muted-foreground ui:hover:bg-muted ui:hover:text-foreground flex size-9 items-center justify-center rounded-md transition-colors disabled:pointer-events-none disabled:opacity-40"
              disabled={attachedFiles.length >= MAX_CHAT_ATTACHMENTS}
              title={$t('course.creator.attach_hint')}
              aria-label={$t('course.creator.attach')}
              onclick={() => fileInput?.click()}
            >
              <PaperclipIcon size={16} />
            </button>
          {/snippet}
        </CourseCreator>

        <p class="ui:text-muted-foreground my-3 text-center text-sm font-medium">
          {$t('course.creator.template.heading')}
        </p>
        <div class="grid gap-3 sm:grid-cols-3">
          {#each COURSE_TEMPLATES as template (template.id)}
            {@const display = DISPLAY_BY_ID[template.id]}
            {@const isSelected = selectedTemplateId === template.id}
            <button
              type="button"
              class="group ui:focus-visible:ring-ring/50 flex h-full min-h-[168px] w-full cursor-pointer flex-col items-start gap-3 rounded-2xl border p-5 text-left transition-colors focus-visible:ring-[3px] focus-visible:outline-none sm:p-6 {isSelected
                ? 'ui:bg-primary/5 ui:border-primary ui:ring-primary/20 ring-2'
                : 'ui:bg-card ui:border-border ui:hover:border-primary'}"
              onclick={() => selectTemplate(template)}
              aria-label={$t(display.titleKey)}
              aria-pressed={isSelected}
            >
              <div
                class="ui:text-primary ui:bg-primary/10 flex size-10 shrink-0 items-center justify-center rounded-lg"
              >
                {#if display.iconName === 'GraduationCap'}
                  <GraduationCapIcon class="size-6" />
                {:else if display.iconName === 'Compass'}
                  <CompassIcon class="size-6" />
                {:else}
                  <AwardIcon class="size-6" />
                {/if}
              </div>
              <span class="ui:text-foreground text-sm leading-tight font-semibold">
                {$t(display.titleKey)}
              </span>
              <span class="ui:text-muted-foreground text-xs leading-snug">
                {$t(display.descriptionKey)}
              </span>
            </button>
          {/each}
        </div>

        <HomeTemplateSection />
      </div>
    </div>
  </div>
{/if}
