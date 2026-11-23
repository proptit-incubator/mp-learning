<script lang="ts">
  import { InputField } from '@cio/ui/custom/input-field';
  import * as Select from '@cio/ui/base/select';
  import { Label } from '@cio/ui/base/label';
  import { t } from '$lib/utils/functions/translations';
  import { courseApi, exerciseApi } from '$features/course/api';
  import { profile } from '$lib/utils/store/user';
  import { ContentType } from '@cio/utils/constants/content';
  import type { StepperState, StepperActions, BaseStepperProps } from './types';
  import { EXERCISE_STEPPER_DEFAULT_STATE } from './constants';

  interface Props extends BaseStepperProps {
    /** Lessons of the chosen chapter the exercise can be attached to. */
    lessons: Array<{ id: string; title: string }>;
    stepperState: StepperState;
  }

  let {
    courseId,
    sectionId,
    order,
    onCreated,
    canCreate,
    session,
    lessons,
    stepperState = $bindable(EXERCISE_STEPPER_DEFAULT_STATE)
  }: Props = $props();

  const NO_LESSON = '';

  let isLoading = $state(false);
  let title = $state('');
  let lessonId = $state(NO_LESSON);

  const selectedLesson = $derived(lessons.find((lesson) => lesson.id === lessonId));

  async function handleAddExercise() {
    if (!title.trim() || !canCreate || isLoading) return;

    const startedSession = session;
    isLoading = true;
    try {
      const trimmedTitle = title.trim();
      const createdExercise = await exerciseApi.create(
        courseId,
        {
          title: trimmedTitle,
          sectionId,
          lessonId: selectedLesson?.id,
          order
        },
        { silent: true }
      );

      if (createdExercise) {
        const profileId = $profile?.id;
        if (profileId) {
          void courseApi.refreshCourse(courseId, profileId).catch((refreshError) => {
            console.error('Failed to refresh course after exercise create:', refreshError);
          });
        }

        onCreated(
          {
            id: createdExercise.id,
            title: createdExercise.title ?? trimmedTitle,
            type: ContentType.Exercise,
            order
          },
          startedSession
        );
      }
    } finally {
      isLoading = false;
    }
  }

  const canProceed = $derived(title.trim().length > 0 && canCreate);
  const primaryActionLabel = $derived($t('course.navItem.lessons.exercises.new_exercise_modal.finish'));

  $effect(() => {
    const next = {
      currentStep: 0,
      totalSteps: 1,
      canProceed,
      isSubmitting: isLoading,
      primaryActionLabel
    };
    if (
      stepperState.canProceed !== next.canProceed ||
      stepperState.isSubmitting !== next.isSubmitting ||
      stepperState.primaryActionLabel !== next.primaryActionLabel ||
      stepperState.totalSteps !== next.totalSteps
    ) {
      stepperState = next;
    }
  });

  export const actions: StepperActions = {
    async next() {
      await handleAddExercise();
    },

    back() {},

    reset() {
      title = '';
      lessonId = NO_LESSON;
      isLoading = false;
      stepperState = { ...EXERCISE_STEPPER_DEFAULT_STATE };
    }
  };
</script>

<div class="w-full">
  <InputField
    label={$t('course.navItem.lessons.exercises.new_exercise_modal.title')}
    bind:value={title}
    autoFocus={true}
    placeholder={$t('course.navItem.lessons.exercises.new_exercise_modal.title_placeholder')}
    className="my-4 w-full"
  />

  {#if lessons.length > 0}
    <Label class="text-md mb-1 font-bold">{$t('course.navItem.lessons.add_content_lesson_label')}</Label>
    <Select.Root type="single" bind:value={lessonId}>
      <Select.Trigger class="h-10 w-full max-w-full">
        {selectedLesson?.title ?? $t('course.navItem.lessons.add_content_no_lesson')}
      </Select.Trigger>
      <Select.Content>
        <Select.Group>
          <Select.Item value={NO_LESSON}>{$t('course.navItem.lessons.add_content_no_lesson')}</Select.Item>
          {#each lessons as lesson (lesson.id)}
            <Select.Item value={lesson.id}>{lesson.title}</Select.Item>
          {/each}
        </Select.Group>
      </Select.Content>
    </Select.Root>
  {/if}
</div>
