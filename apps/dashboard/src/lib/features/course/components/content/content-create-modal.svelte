<script lang="ts">
  import * as Dialog from '@cio/ui/base/dialog';
  import * as Select from '@cio/ui/base/select';
  import { Button } from '@cio/ui/base/button';
  import { Label } from '@cio/ui/base/label';
  import { InputField } from '@cio/ui/custom/input-field';
  import { RadioOptionCardGroup } from '@cio/ui/custom/radio-option-card';
  import { contentCreateStore, contentCreateStoreUtils } from './store';
  import { openAddContentModal } from './open-content-create';
  import { ContentType } from '@cio/utils/constants/content';
  import {
    calculateNextSectionOrder,
    calculateNextContentOrder,
    UNGROUPED_SECTION_KEY
  } from '@cio/utils/functions/course-content';
  import { courseApi, lessonApi } from '$features/course/api';
  import { profile } from '$lib/utils/store/user';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import ExerciseCreateStepper from './exercise-create-stepper.svelte';
  import SectionCreateStepper from './section-create-stepper.svelte';
  import LessonCreateStepper from './lesson-create-stepper.svelte';
  import * as Alert from '@cio/ui/base/alert';
  import { getContentRoute } from '$features/course/utils/content';
  import type { CreatedContent, LockedSection, StepperRef, StepperState } from './types';
  import { DEFAULT_STEPPER_STATE, CONTENT_OPTIONS, SUCCESS_SENTENCE_KEYS, REPEAT_LABEL_KEYS } from './constants';
  import { t } from '$lib/utils/functions/translations';
  import { preventDefault } from '$lib/utils/functions/svelte';
  import { shouldIgnoreGlobalShortcut } from '$lib/utils/functions/keyboard';
  import { isCourseLearnerView } from '$lib/utils/store/app';
  import { tick, untrack, onDestroy } from 'svelte';
  import CheckCircle2Icon from '@lucide/svelte/icons/check-circle-2';

  type ModalPhase = 'form' | 'success';

  let phase = $state<ModalPhase>('form');
  let createdContent = $state<CreatedContent | null>(null);
  /** Modal-local section context for the section -> Add content handoff. */
  let lockedSection = $state<LockedSection | null>(null);
  /** Guards stale async creates when the modal closes or reopens mid-flight. */
  let modalSession = $state(0);
  let initialSelectedType = ContentType.Lesson;
  let selectedType = $state<ContentType>(initialSelectedType);
  let sectionId = $state('');
  let firstSectionTitle = $state('');
  let isCreatingFirstSection = $state(false);
  let primarySuccessButton: HTMLButtonElement | null = $state(null);
  let dialogContent: HTMLElement | null = $state(null);

  // ============================================
  // STEPPER COMPONENT REFERENCES
  // ============================================
  let sectionStepper: StepperRef | undefined = $state();
  let lessonStepper: StepperRef | undefined = $state();
  let exerciseStepper: StepperRef | undefined = $state();

  // ============================================
  // UNIFIED STEPPER STATE
  // ============================================
  const activeStepper = $derived(
    selectedType === ContentType.Section
      ? sectionStepper
      : selectedType === ContentType.Lesson
        ? lessonStepper
        : selectedType === ContentType.Exercise
          ? exerciseStepper
          : undefined
  );

  let sectionStepperState = $state<StepperState>({ ...DEFAULT_STEPPER_STATE });
  let lessonStepperState = $state<StepperState>({ ...DEFAULT_STEPPER_STATE });
  let exerciseStepperState = $state<StepperState>({ ...DEFAULT_STEPPER_STATE });

  const stepperState = $derived(
    selectedType === ContentType.Section
      ? sectionStepperState
      : selectedType === ContentType.Lesson
        ? lessonStepperState
        : selectedType === ContentType.Exercise
          ? exerciseStepperState
          : DEFAULT_STEPPER_STATE
  );

  const sections = $derived(
    (courseApi.course?.content?.sections || []).filter((section) => section.id !== UNGROUPED_SECTION_KEY)
  );
  /**
   * True when section is locked by context: either opened from a specific section
   * in the sidebar (store sectionId), or continuing into a freshly created section (lockedSection).
   */
  const sectionFromContext = $derived(!!$contentCreateStore.sectionId || !!lockedSection);
  const visibleContentOptions = $derived(
    sectionFromContext ? CONTENT_OPTIONS.filter((option) => option.type !== ContentType.Section) : CONTENT_OPTIONS
  );
  const contentOptionsForGroup = $derived(
    visibleContentOptions.map((o) => ({
      id: o.id,
      title: $t(o.titleKey),
      description: $t(o.descriptionKey),
      value: o.type
    }))
  );
  const requiresSection = $derived(selectedType !== ContentType.Section);
  const hasSections = $derived(sections.length > 0 || sectionFromContext);
  const needsFirstSection = $derived(requiresSection && !hasSections);
  const canCreateLessonOrExercise = $derived(
    needsFirstSection ? firstSectionTitle.trim().length > 0 : hasSections && !!sectionId
  );
  const sectionLessons = $derived(
    (courseApi.course?.content?.sections.find((section) => section.id === sectionId)?.items ?? [])
      .filter((item) => item.type === ContentType.Lesson)
      .map((item) => ({ id: item.id, title: item.title ?? '' }))
  );
  const successSentenceKey = $derived(createdContent ? SUCCESS_SENTENCE_KEYS[createdContent.type] : '');
  const repeatLabelKey = $derived(createdContent ? REPEAT_LABEL_KEYS[createdContent.type] : '');
  const isSectionSuccess = $derived(createdContent?.type === ContentType.Section);
  const primarySuccessLabel = $derived(
    isSectionSuccess
      ? $t('course.navItem.lessons.add_content_add_to_section')
      : $t('course.navItem.lessons.add_content_open_now')
  );

  const courseId = $derived(courseApi.course?.id || '');
  const effectiveSectionId = $derived(requiresSection && sectionId ? sectionId : undefined);
  /** Local reserved orders for sections created in this modal session while refreshCourse is pending */
  let reservedSectionOrders = $state<number[]>([]);
  /** Local reserved orders for lessons/exercises created in this modal session (keyed by sectionId or UNGROUPED_SECTION_KEY) */
  let reservedContentOrders = $state<Record<string, number[]>>({});

  const nextContentOrder = $derived(getNextContentOrder(effectiveSectionId));

  function getNextSectionOrder() {
    const standaloneOrders =
      courseApi.course?.content?.sections
        .find((section) => section.id === UNGROUPED_SECTION_KEY)
        ?.items.map((item) => item.order ?? 0) ?? [];
    const reservedRootOrders = reservedContentOrders[UNGROUPED_SECTION_KEY] ?? [];
    return calculateNextSectionOrder(sections, [...reservedSectionOrders, ...standaloneOrders, ...reservedRootOrders]);
  }

  function getContentReservationKey(targetSectionId?: string) {
    return targetSectionId ?? UNGROUPED_SECTION_KEY;
  }

  function getNextContentOrder(targetSectionId?: string) {
    const key = getContentReservationKey(targetSectionId);
    return calculateNextContentOrder(courseApi.course?.content, targetSectionId, [
      ...(reservedContentOrders[key] ?? []),
      ...(!targetSectionId ? reservedSectionOrders : [])
    ]);
  }

  function resetModalState() {
    phase = 'form';
    createdContent = null;
    lockedSection = null;
    firstSectionTitle = '';
    reservedSectionOrders = [];
    reservedContentOrders = {};
  }

  function resetStepperStates() {
    sectionStepperState = { ...DEFAULT_STEPPER_STATE };
    lessonStepperState = { ...DEFAULT_STEPPER_STATE };
    exerciseStepperState = { ...DEFAULT_STEPPER_STATE };
  }

  function resetAllSteppers() {
    sectionStepper?.actions.reset();
    lessonStepper?.actions.reset();
    exerciseStepper?.actions.reset();
    resetStepperStates();
  }

  let closeResetTimeout: ReturnType<typeof setTimeout> | null = null;

  $effect(() => {
    if ($contentCreateStore.open) {
      if (closeResetTimeout) {
        clearTimeout(closeResetTimeout);
        closeResetTimeout = null;
      }
      untrack(() => {
        modalSession += 1;
        resetModalState();
        selectedType = $contentCreateStore.initialType ?? ContentType.Lesson;
        sectionId = $contentCreateStore.sectionId || sections[0]?.id || '';

        resetAllSteppers();
      });
    }
  });

  function resetFormState() {
    phase = 'form';
    createdContent = null;
    resetStepperStates();
  }

  function closeModal() {
    // Invalidate any in-flight create so a late success is discarded.
    modalSession += 1;
    contentCreateStoreUtils.close();

    // Defer resetting content/phase until after the dialog's exit animation
    // completes to avoid flickering the underlying form/stepper while fading out.
    if (closeResetTimeout) clearTimeout(closeResetTimeout);
    closeResetTimeout = setTimeout(() => {
      if (!$contentCreateStore.open) {
        resetModalState();
      }
    }, 250);
  }

  onDestroy(() => {
    if (closeResetTimeout) {
      clearTimeout(closeResetTimeout);
      closeResetTimeout = null;
    }
  });

  function handleCreated(content: CreatedContent, startedSession?: number) {
    if (!$contentCreateStore.open) return;
    if (startedSession !== undefined && startedSession !== modalSession) return;

    if (content.type === ContentType.Lesson) {
      openCreatedLessonEditor(content);
      return;
    }

    const currentSession = modalSession;
    const nextCreatedContent = { ...content };
    createdContent = nextCreatedContent;
    phase = 'success';

    // Reserve the created order so consecutive "Create another" actions generate distinct orders
    if (content.type === ContentType.Section) {
      const allocatedOrder = content.order ?? getNextSectionOrder();
      reservedSectionOrders = [...reservedSectionOrders, allocatedOrder];
    } else {
      const key = getContentReservationKey(effectiveSectionId);
      const allocatedOrder = content.order ?? nextContentOrder;
      reservedContentOrders = {
        ...reservedContentOrders,
        [key]: [...(reservedContentOrders[key] ?? []), allocatedOrder]
      };
    }

    return tick().then(() => {
      if (!$contentCreateStore.open || currentSession !== modalSession) return;

      primarySuccessButton?.focus();
    });
  }

  function openCreatedLessonEditor(lesson: CreatedContent) {
    const route = getContentRoute(courseId, lesson);
    closeModal();
    goto(resolve(`${route}?mode=edit`, {})).catch((error) => {
      console.error('Failed to open the new lesson:', error);
    });
  }

  /** Creates the course's first chapter from the inline title and locks the form to it. Resolves false on failure. */
  async function createFirstSection(): Promise<boolean> {
    const title = firstSectionTitle.trim();
    isCreatingFirstSection = true;
    const createdSection = await lessonApi.createSection(courseId, { title, courseId, order: getNextSectionOrder() });
    isCreatingFirstSection = false;
    if (!createdSection) return false;

    lockedSection = { id: createdSection.id, title: createdSection.title ?? title };
    sectionId = createdSection.id;
    const profileId = $profile?.id;
    if (profileId) void courseApi.refreshCourse(courseId, profileId);
    await tick();

    return true;
  }

  function focusModalEntry() {
    if (!dialogContent) return;

    if (phase === 'success') {
      primarySuccessButton?.focus();
      return;
    }

    dialogContent.querySelector<HTMLInputElement>('input:not([type="hidden"]):not([disabled])')?.focus();
  }

  function handleOpenAutoFocus(event: Event) {
    event.preventDefault();
    void tick().then(focusModalEntry);
  }

  function focusFormAfterTypeChange() {
    void tick().then(focusModalEntry);
  }

  async function handleUnifiedNext() {
    if (!stepperState.canProceed || stepperState.isSubmitting || isCreatingFirstSection) return;
    if (needsFirstSection && !(await createFirstSection())) return;

    await activeStepper?.actions.next();
  }

  function handleCreateAnother() {
    if (!createdContent) return;

    selectedType = createdContent.type;
    resetFormState();
    activeStepper?.actions.reset();
    void tick().then(focusModalEntry);
  }

  function handleLater() {
    closeModal();
  }

  function handlePrimarySuccess() {
    if (!createdContent) return;

    const successContent = { ...createdContent };

    if (successContent.type === ContentType.Section) {
      const nextLockedSection = { id: successContent.id, title: successContent.title };
      lockedSection = nextLockedSection;
      selectedType = initialSelectedType;
      sectionId = nextLockedSection.id;
      resetFormState();
      lessonStepper?.actions.reset();
      void tick().then(focusModalEntry);
      return;
    }

    const route = courseId ? getContentRoute(courseId, successContent) : '';
    if (!route) return;

    closeModal();
    goto(resolve(route, {})).catch((error) => {
      console.error('Failed to navigate to created content:', error);
    });
  }

  function handleAddContentShortcut(event: KeyboardEvent) {
    if (!(event.metaKey || event.ctrlKey) || !event.shiftKey || event.key.toLowerCase() !== 'n') {
      return;
    }

    if ($isCourseLearnerView || !courseId) {
      return;
    }

    event.preventDefault();

    if ($contentCreateStore.open || shouldIgnoreGlobalShortcut()) {
      return;
    }

    openAddContentModal(courseId);
  }
</script>

<svelte:window onkeydown={handleAddContentShortcut} />

<Dialog.Root bind:open={$contentCreateStore.open} onOpenChange={(isOpen) => !isOpen && closeModal()}>
  <Dialog.Content
    bind:ref={dialogContent}
    class="flex max-h-[calc(100dvh-3rem)] max-w-xl! flex-col overflow-hidden sm:max-h-170"
    onOpenAutoFocus={handleOpenAutoFocus}
  >
    <Dialog.Header>
      <Dialog.Title>{$t('course.navItem.lessons.add_content')}</Dialog.Title>
    </Dialog.Header>

    <div role="status" aria-live="polite" class="ui:sr-only">
      {phase === 'success' && successSentenceKey ? $t(successSentenceKey) : ''}
    </div>

    <div class="min-h-0 flex-1 overflow-x-hidden overflow-y-auto p-1">
      {#if phase === 'success' && createdContent}
        <Alert.Root>
          <CheckCircle2Icon />
          <Alert.Title>{$t(successSentenceKey)}</Alert.Title>
          <Alert.Description>{createdContent.title}</Alert.Description>
        </Alert.Root>
        <Dialog.Footer class="mt-6 flex flex-row flex-wrap items-center justify-between gap-2.5 sm:justify-between">
          <Button variant="secondary" size="sm" onclick={handleCreateAnother}>
            {$t(repeatLabelKey)}
          </Button>
          <div class="flex items-center gap-2">
            <Button variant="outline" size="sm" onclick={handleLater}>
              {$t('course.navItem.lessons.add_content_later')}
            </Button>
            <Button bind:ref={primarySuccessButton} size="sm" onclick={handlePrimarySuccess}>
              {primarySuccessLabel}
            </Button>
          </div>
        </Dialog.Footer>
      {:else}
        <!-- Create content - Section | Lesson | Exercise -->
        <form class="flex flex-col gap-4 px-1" onsubmit={preventDefault(handleUnifiedNext)}>
          <RadioOptionCardGroup
            options={contentOptionsForGroup}
            bind:value={selectedType}
            class={contentOptionsForGroup.length >= 3 ? 'md:grid-cols-3' : 'md:grid-cols-2'}
            onConfirm={focusFormAfterTypeChange}
          />

          {#if requiresSection}
            <div>
              <Label class="text-md mb-1 font-bold">{$t('course.navItem.lessons.add_content_section_label')}</Label>
              {#if sectionFromContext}
                <p class="ui:text-muted-foreground text-sm wrap-break-word">
                  {$t('course.navItem.lessons.add_content_adding_to')}
                  <strong>
                    {lockedSection?.title ??
                      sections.find((s) => s.id === sectionId)?.title ??
                      $t('course.navItem.lessons.add_content_section_fallback')}
                  </strong>
                </p>
              {:else if !hasSections}
                <p class="ui:text-muted-foreground mb-2 text-sm">
                  {$t('course.navItem.lessons.add_content_no_sections')}
                </p>
                <InputField
                  label={$t('course.navItem.lessons.add_content_first_section_title')}
                  bind:value={firstSectionTitle}
                  className="w-full"
                  isRequired={true}
                  placeholder={$t('course.navItem.lessons.add_content_section_title_placeholder')}
                  testId="add-content-first-section-title"
                />
              {:else}
                <Select.Root
                  type="single"
                  value={sectionId}
                  onValueChange={(value) => {
                    if (value) sectionId = value;
                  }}
                >
                  <Select.Trigger class="h-10 w-full max-w-full">
                    {sections.find((s) => s.id === sectionId)?.title ||
                      $t('course.navItem.lessons.add_content_section_label')}
                  </Select.Trigger>
                  <Select.Content>
                    <Select.Group>
                      {#each sections as section (section.id)}
                        <Select.Item value={section.id}>{section.title}</Select.Item>
                      {/each}
                    </Select.Group>
                  </Select.Content>
                </Select.Root>
              {/if}
            </div>
          {/if}

          {#if selectedType === ContentType.Section}
            <SectionCreateStepper
              bind:this={sectionStepper}
              bind:stepperState={sectionStepperState}
              {courseId}
              order={getNextSectionOrder()}
              canCreate={true}
              sections={sections.map((s) => ({ id: s.id, order: s.order ?? undefined }))}
              session={modalSession}
              onCreated={handleCreated}
            />
          {:else if selectedType === ContentType.Lesson}
            <LessonCreateStepper
              bind:this={lessonStepper}
              bind:stepperState={lessonStepperState}
              {courseId}
              sectionId={effectiveSectionId}
              order={nextContentOrder}
              canCreate={canCreateLessonOrExercise}
              session={modalSession}
              onCreated={handleCreated}
            />
          {:else if selectedType === ContentType.Exercise}
            <ExerciseCreateStepper
              bind:this={exerciseStepper}
              bind:stepperState={exerciseStepperState}
              {courseId}
              sectionId={effectiveSectionId}
              lessons={sectionLessons}
              order={nextContentOrder}
              canCreate={canCreateLessonOrExercise}
              session={modalSession}
              onCreated={handleCreated}
            />
          {/if}

          <Dialog.Footer class="mt-2 flex flex-row flex-wrap items-center justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onclick={closeModal}>
              {$t('course.navItem.lessons.add_lesson.cancel')}
            </Button>
            <Button
              type="submit"
              size="sm"
              loading={stepperState.isSubmitting || isCreatingFirstSection}
              disabled={!stepperState.canProceed}
            >
              {stepperState.primaryActionLabel}
            </Button>
          </Dialog.Footer>
        </form>
      {/if}
    </div>
  </Dialog.Content>
</Dialog.Root>
